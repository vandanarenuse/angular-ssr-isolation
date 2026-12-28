import { Component, computed, signal } from '@angular/core';
import type {
  DemoScenarioId,
  ExecutionHistoryEntry,
  RunScenarioResponse,
  ScenarioDescriptor,
} from './dashboard.types.js';

export const DEMO_SCENARIOS: readonly ScenarioDescriptor[] = [
  {
    id: 'isolated',
    title: 'Isolated Multi-User SSR',
    description:
      'Verifies concurrent User A and User B requests remain isolated with valid TransferState keys, cache headers, and HTTP 200.',
    expectedOutcome: 'PASS',
    isSimulatedLeak: false,
  },
  {
    id: 'leak-both',
    title: 'Simulated HTML + TransferState Leak',
    description:
      'Triggers a synthetic server state leak where User A canary appears in User B rendered HTML and ng-state.',
    expectedOutcome: 'FAIL',
    isSimulatedLeak: true,
  },
  {
    id: 'leak-transfer-state-only',
    title: 'Simulated User-Scoped TransferState Leak',
    description:
      'Triggers a synthetic leak inside ng-state only, detected by userScopedKeys without duplicate HTML findings.',
    expectedOutcome: 'FAIL',
    isSimulatedLeak: true,
  },
  {
    id: 'missing-expected-key',
    title: 'Missing Expected TransferState Key',
    description:
      'Requires a non-existent TransferState key ("missingDemoKey") to verify TRANSFER_STATE_KEY_MISSING detection.',
    expectedOutcome: 'FAIL',
    isSimulatedLeak: false,
  },
  {
    id: 'unexpected-status',
    title: 'Unexpected HTTP Status',
    description:
      'Expects HTTP 201 against /profile (which returns HTTP 200) to verify UNEXPECTED_HTTP_STATUS detection.',
    expectedOutcome: 'FAIL',
    isSimulatedLeak: false,
  },
];

const REMEDIATION_BY_CODE: Record<string, string> = {
  HTML_CANARY_LEAK:
    'Inspect SSR data handling, shared singletons, module-level state, and per-request response isolation.',
  TRANSFER_STATE_CANARY_LEAK:
    'Ensure Angular TransferState and HttpTransferCache are strictly scoped per request and do not share state across users.',
  TRANSFER_STATE_MALFORMED:
    'Verify the SSR response emits a single valid JSON object inside <script id="...-state"> without duplicate or truncated tags.',
  TRANSFER_STATE_MISSING:
    'Verify that Angular SSR TransferState is emitted inside <script id="...-state"> on this route, or remove expectedKeys if TransferState is not used.',
  TRANSFER_STATE_KEY_MISSING:
    'Verify the expected TransferState key name (including HttpTransferCache key formatting) and ensure the server populates it during SSR.',
  CACHE_CONTROL_UNSAFE:
    'Set Cache-Control to include "private" or "no-store" (without "public" or "s-maxage") on user-specific SSR responses.',
  VARY_HEADER_MISSING:
    'Add the expected request headers (such as Cookie or Authorization) to the HTTP Vary response header.',
  ANONYMOUS_SHARED_RESPONSE_LEAK:
    'Review reverse-proxy/CDN caching, in-memory route caches, and shared server state so authenticated responses are never served to anonymous users.',
  UNEXPECTED_HTTP_STATUS:
    'Check SSR endpoint routing, redirects, server errors, and configured expectedStatus.',
  HTTP_REQUEST_ERROR:
    'Verify the target server is reachable, responds within timeoutMs, and handles requests without throwing or aborting.',
  PLUGIN_ERROR:
    'Inspect the failing plugin implementation to ensure inspectResponse and transformBodyForHtmlCheck handle inputs safely.',
};

@Component({
  selector: 'app-dashboard',
  standalone: true,
  styleUrl: './dashboard.css',
  template: `
    <main class="workbench">
      <section id="overview" class="overview-header">
        <div>
          <h1>SSR Isolation Workbench</h1>
          <p class="intro">
            Run deterministic cross-user SSR isolation checks against
            <code>/profile</code> and inspect redacted security findings.
          </p>
        </div>
        <div class="session-summary" aria-label="Session summary">
          <span>Scenarios: <strong>{{ scenarios.length }}</strong></span>
          <span>Passed: <strong class="text-pass" data-testid="passed-count">{{ passedCount() }}</strong></span>
          <span>Failed: <strong class="text-fail" data-testid="failed-count">{{ failedCount() }}</strong></span>
          <span>Findings: <strong data-testid="total-findings-count">{{ totalFindingsCount() }}</strong></span>
        </div>
      </section>

      <div class="notice-bar" role="note" data-testid="synthetic-warning">
        <strong>Synthetic Demo Environment:</strong> Deliberate leak scenarios
        use test-only headers to simulate SSR isolation bugs. A
        <code>FAIL</code> outcome on a leak scenario confirms detection worked
        as intended and is not a production vulnerability.
      </div>

      <section id="scenarios" class="workspace-grid" aria-label="Scenario workspace">
        <aside class="surface scenario-pane" aria-label="Test scenarios">
          <div class="pane-head">
            <h2>Test Scenarios</h2>
            <span class="pane-meta">Target: <code>/profile</code></span>
          </div>

          <ul class="scenario-list">
            @for (scenario of scenarios; track scenario.id) {
              <li
                class="scenario-row"
                [class.selected]="selectedScenarioId() === scenario.id"
                [attr.data-testid]="'scenario-' + scenario.id"
                (click)="selectScenario(scenario.id)"
              >
                <div class="scenario-row-main">
                  <div class="scenario-title-line">
                    <span class="scenario-name">{{ scenario.title }}</span>
                    <span
                      class="expected-label"
                      [class.expected-pass]="scenario.expectedOutcome === 'PASS'"
                      [class.expected-fail]="scenario.expectedOutcome === 'FAIL'"
                    >
                      Expected: {{ scenario.expectedOutcome }}
                    </span>
                  </div>
                  <p class="scenario-desc">{{ scenario.description }}</p>
                </div>
                <button
                  type="button"
                  class="run-btn"
                  [attr.data-testid]="'run-' + scenario.id"
                  [disabled]="runningScenario() !== null"
                  (click)="$event.stopPropagation(); runScenario(scenario.id)"
                >
                  {{
                    runningScenario() === scenario.id ? 'Running...' : 'Run'
                  }}
                </button>
              </li>
            }
          </ul>
        </aside>

        <section
          class="surface result-pane"
          aria-label="Execution result workspace"
          aria-live="polite"
          data-testid="result-panel"
        >
          <div class="execution-status-bar" data-testid="execution-status-bar">
            @if (runningScenario(); as activeId) {
              <div class="status-inline status-running" data-testid="loading-state">
                <span class="spinner" aria-hidden="true"></span>
                <span>
                  Running scenario: <strong>{{ getScenarioTitle(activeId) }}</strong>...
                </span>
              </div>
            } @else if (errorMessage(); as err) {
              <div class="status-inline status-error" role="alert" data-testid="error-box">
                <strong>Execution Error:</strong> {{ err }}
              </div>
            } @else if (latestResult(); as current) {
              <div class="status-inline status-idle">
                <span>
                  Latest result: <strong>{{ current.title }}</strong>
                </span>
              </div>
            } @else {
              <div class="status-inline status-idle">
                <span>Select a scenario on the left and click Run.</span>
              </div>
            }
          </div>

          @if (latestResult(); as result) {
            <div class="result-content" data-testid="latest-result">
              <!-- A. Overall Result -->
              <div class="result-overall">
                <div>
                  <span class="eyebrow">A. Overall Result</span>
                  <h2>{{ result.title }}</h2>
                </div>
                <span
                  class="verdict"
                  [class.verdict-pass]="result.report.passed"
                  [class.verdict-fail]="!result.report.passed"
                  data-testid="result-badge"
                >
                  {{ result.report.passed ? 'PASS' : 'FAIL' }}
                </span>
              </div>

              <div class="outcome-bar" data-testid="outcome-comparison">
                <span>
                  Expected:
                  <strong>{{ getExpectedOutcome(result.scenarioId) }}</strong>
                </span>
                <span>
                  Actual:
                  <strong>{{ result.report.passed ? 'PASS' : 'FAIL' }}</strong>
                </span>
                <span class="outcome-note">{{ getOutcomeSummary(result) }}</span>
              </div>

              <!-- B. Human-Readable Explanation -->
              <div class="result-block">
                <span class="eyebrow">B. Explanation</span>
                <dl class="explain-list">
                  <div>
                    <dt>What was tested</dt>
                    <dd>{{ getWhatWasTested(result.scenarioId) }}</dd>
                  </div>
                  <div>
                    <dt>What happened</dt>
                    <dd>{{ getWhatHappened(result) }}</dd>
                  </div>
                  <div>
                    <dt>Why it {{ result.report.passed ? 'passed' : 'failed' }}</dt>
                    <dd>{{ getWhyOutcome(result) }}</dd>
                  </div>
                </dl>
              </div>

              <!-- C. Summary -->
              <div class="result-block">
                <span class="eyebrow">C. Summary</span>
                <div class="summary-strip">
                  <div>
                    <span class="meta-label">Total Requests</span>
                    <strong>{{ result.report.totalRequests }}</strong>
                  </div>
                  <div>
                    <span class="meta-label">Findings</span>
                    <strong>{{ result.report.findings.length }}</strong>
                  </div>
                  <div>
                    <span class="meta-label">Synthetic Users</span>
                    <span class="user-inline-list">
                      @for (user of result.report.userResults; track user.userId) {
                        <span class="user-chip">
                          {{ user.userId }}:
                          <strong
                            [class.text-pass]="user.status === 'PASS'"
                            [class.text-fail]="user.status === 'FAIL'"
                          >
                            {{ user.status }}
                          </strong>
                          ({{ user.findingsCount }})
                        </span>
                      }
                    </span>
                  </div>
                </div>
              </div>

              <!-- D. Findings -->
              <div class="result-block">
                <span class="eyebrow">
                  D. Findings ({{ result.report.findings.length }})
                </span>
                @if (result.report.findings.length === 0) {
                  <p class="clean-state">
                    No isolation violations or validation errors detected.
                  </p>
                } @else {
                  <div class="findings-list">
                    @for (finding of result.report.findings; track $index) {
                      <article class="finding-item">
                        <div class="finding-head">
                          <code class="finding-code">{{ finding.code }}</code>
                          <span
                            class="severity-text"
                            [class.text-fail]="finding.severity === 'error'"
                            [class.text-warn]="finding.severity === 'warning'"
                          >
                            {{ finding.severity.toUpperCase() }}
                          </span>
                        </div>
                        <p class="finding-explain">{{ finding.message }}</p>
                        <div class="finding-evidence">
                          <span>Observed in: <code>{{ finding.observedInUser }}</code></span>
                          @if (finding.violatedUserBoundary) {
                            <span>
                              Violated boundary:
                              <code>{{ finding.violatedUserBoundary }}</code>
                            </span>
                          }
                          @for (entry of formatDetailEntries(finding.details); track entry.key) {
                            <span>{{ entry.key }}=<code>{{ entry.value }}</code></span>
                          }
                        </div>
                        <p class="finding-remediation">
                          <strong>Remediation:</strong>
                          {{ getRemediation(finding.code) }}
                        </p>
                      </article>
                    }
                  </div>
                }
              </div>

              <!-- E. Technical Details -->
              <details class="tech-details" data-testid="technical-details">
                <summary>E. Technical Details (formatIsolationReport)</summary>
                <pre class="report-pre" data-testid="formatted-report">{{
                  result.formattedReport
                }}</pre>
              </details>
            </div>
          } @else if (!runningScenario()) {
            <div class="empty-workspace" data-testid="empty-result-panel">
              <h2>Select and Run a Scenario</h2>
              <p class="muted">
                Choose any scenario from the list on the left and click
                <strong>Run</strong>. The verdict, plain-language explanation,
                findings, and remediation appear here immediately.
              </p>
            </div>
          }
        </section>
      </section>

      <section id="history" class="surface history-pane" aria-label="Execution history" data-testid="history-panel">
        <div class="pane-head">
          <h2>Execution History</h2>
          <span class="pane-meta">{{ history().length }} recorded</span>
        </div>

        @if (history().length === 0) {
          <p class="muted">No scenarios executed in this session yet.</p>
        } @else {
          <div class="history-table-wrap">
            <table class="history-table">
              <thead>
                <tr>
                  <th>Scenario</th>
                  <th>Time</th>
                  <th>Result</th>
                  <th>Findings</th>
                </tr>
              </thead>
              <tbody>
                @for (entry of history(); track entry.id; let isFirst = $first) {
                  <tr
                    class="history-row"
                    [class.latest-row]="isFirst"
                    [class.inspected-row]="inspectedHistoryId() === entry.id"
                    (click)="inspectHistoryEntry(entry)"
                  >
                    <td>
                      <span class="history-name">{{ entry.title }}</span>
                      @if (isFirst) {
                        <span class="latest-marker">Latest</span>
                      }
                    </td>
                    <td class="mono">{{ entry.executedAt }}</td>
                    <td>
                      <strong
                        [class.text-pass]="entry.passed"
                        [class.text-fail]="!entry.passed"
                      >
                        {{ entry.passed ? 'PASS' : 'FAIL' }}
                      </strong>
                    </td>
                    <td class="mono">{{ entry.findingsCount }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>
    </main>
  `,
})
export class DashboardComponent {
  protected readonly scenarios = DEMO_SCENARIOS;
  protected readonly selectedScenarioId = signal<DemoScenarioId>('isolated');
  protected readonly runningScenario = signal<DemoScenarioId | null>(null);
  protected readonly latestResult = signal<RunScenarioResponse | null>(null);
  protected readonly inspectedHistoryId = signal<number | null>(null);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly history = signal<ExecutionHistoryEntry[]>([]);

  private nextHistoryId = 1;

  protected readonly passedCount = computed(
    () => this.history().filter((e) => e.passed).length,
  );
  protected readonly failedCount = computed(
    () => this.history().filter((e) => !e.passed).length,
  );
  protected readonly totalFindingsCount = computed(() =>
    this.history().reduce((sum, e) => sum + e.findingsCount, 0),
  );

  protected selectScenario(scenarioId: DemoScenarioId): void {
    this.selectedScenarioId.set(scenarioId);
  }

  protected inspectHistoryEntry(entry: ExecutionHistoryEntry): void {
    this.selectedScenarioId.set(entry.scenarioId);
    this.inspectedHistoryId.set(entry.id);
    this.latestResult.set(entry.response);
    this.errorMessage.set(null);
  }

  protected async runScenario(scenarioId: DemoScenarioId): Promise<void> {
    if (this.runningScenario() !== null) {
      return;
    }

    this.selectedScenarioId.set(scenarioId);
    this.runningScenario.set(scenarioId);
    this.errorMessage.set(null);

    try {
      const response = await fetch('/api/demo/run-scenario', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scenarioId }),
      });

      const data = (await response.json()) as
        | RunScenarioResponse
        | { error?: string };

      if (!response.ok || !('report' in data)) {
        const msg =
          'error' in data && typeof data.error === 'string'
            ? data.error
            : `Request failed with status ${response.status}.`;
        this.errorMessage.set(msg);
        return;
      }

      this.latestResult.set(data);
      const entry: ExecutionHistoryEntry = {
        id: this.nextHistoryId++,
        scenarioId: data.scenarioId,
        title: this.getScenarioTitle(data.scenarioId),
        executedAt: new Date().toLocaleTimeString(),
        passed: data.report.passed,
        findingsCount: data.report.findings.length,
        response: data,
      };
      this.inspectedHistoryId.set(entry.id);
      this.history.update((list) => [entry, ...list]);
    } catch {
      this.errorMessage.set('Failed to reach /api/demo/run-scenario.');
    } finally {
      this.runningScenario.set(null);
    }
  }

  protected getScenarioTitle(id: DemoScenarioId): string {
    return this.scenarios.find((s) => s.id === id)?.title ?? id;
  }

  protected getExpectedOutcome(id: DemoScenarioId): 'PASS' | 'FAIL' {
    return this.scenarios.find((s) => s.id === id)?.expectedOutcome ?? 'PASS';
  }

  protected getOutcomeSummary(result: RunScenarioResponse): string {
    const expected = this.getExpectedOutcome(result.scenarioId);
    const actual = result.report.passed ? 'PASS' : 'FAIL';
    if (expected === 'FAIL' && actual === 'FAIL') {
      return 'Expected demonstration failure (detection triggered as designed).';
    }
    if (expected === actual) {
      return 'Matches expected isolation behavior.';
    }
    return 'Actual outcome differed from expected outcome.';
  }

  protected getWhatWasTested(id: DemoScenarioId): string {
    return (
      this.scenarios.find((s) => s.id === id)?.description ??
      'Concurrent synthetic SSR isolation check on /profile.'
    );
  }

  protected getWhatHappened(result: RunScenarioResponse): string {
    const findingCodes = [
      ...new Set(result.report.findings.map((f) => f.code)),
    ];
    if (findingCodes.length === 0) {
      return `Executed ${result.report.totalRequests} requests against ${result.report.route}; every response returned expected status and isolated user data.`;
    }
    return `Executed ${result.report.totalRequests} requests against ${result.report.route}; detected ${result.report.findings.length} finding(s): ${findingCodes.join(', ')}.`;
  }

  protected getWhyOutcome(result: RunScenarioResponse): string {
    if (result.report.passed) {
      return 'No cross-user HTML or TransferState canary leaks, missing keys, or unexpected HTTP statuses occurred.';
    }
    const first = result.report.findings[0];
    return first
      ? first.message
      : 'One or more isolation or validation checks failed.';
  }

  protected getRemediation(code: string): string {
    return (
      REMEDIATION_BY_CODE[code] ??
      'Review the finding details against the plugin or validation rule that emitted this code.'
    );
  }

  protected formatDetailEntries(
    details?: Record<string, unknown>,
  ): Array<{ key: string; value: string }> {
    if (!details) return [];
    return Object.entries(details).map(([key, value]) => ({
      key,
      value: Array.isArray(value)
        ? value.join(', ')
        : typeof value === 'object' && value !== null
          ? '[REDACTED:object]'
          : String(value ?? 'none'),
    }));
  }
}
