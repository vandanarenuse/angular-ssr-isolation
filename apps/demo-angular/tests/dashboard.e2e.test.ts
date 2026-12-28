import { spawn, type ChildProcess } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { DashboardComponent } from '../src/app/dashboard/dashboard.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const serverEntry = resolve(__dirname, '../dist/demo-angular/server/server.mjs');
const browserDistDir = resolve(__dirname, '../dist/demo-angular/browser');

async function getFreePort(): Promise<number> {
  return new Promise((resolvePort, reject) => {
    const srv = createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      if (!addr || typeof addr === 'string') {
        srv.close(() => reject(new Error('Failed to allocate free port')));
        return;
      }
      const port = addr.port;
      srv.close((err) => (err ? reject(err) : resolvePort(port)));
    });
  });
}

async function waitForServerReady(url: string, timeoutMs = 15000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${url}/profile`, {
        signal: AbortSignal.timeout(1000),
      });
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`Angular SSR server did not become ready within ${timeoutMs}ms`);
}

describe('apps/demo-angular Visual Dashboard & Scenario API E2E', () => {
  let serverProc: ChildProcess | undefined;
  let baseUrl = '';
  let port = 0;

  beforeAll(async () => {
    port = await getFreePort();
    baseUrl = `http://localhost:${port}`;
    serverProc = spawn(process.execPath, [serverEntry], {
      env: { ...process.env, PORT: String(port), NODE_ENV: 'development' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    await waitForServerReady(baseUrl);
  }, 20000);

  afterAll(async () => {
    if (serverProc && !serverProc.killed) {
      serverProc.kill();
    }
  });

  it('renders Security Testing Workbench at / with navigation, 5 scenarios, result workspace, and history', async () => {
    const res = await fetch(`${baseUrl}/`);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('SSR Isolation Workbench');
    expect(html).toContain('Overview');
    expect(html).toContain('Test Scenarios');
    expect(html).toContain('Execution History');
    expect(html).toContain('SSR Profile Target');
    expect(html).toContain('DEMO ENV');
    expect(html).toContain('Synthetic Demo Environment');
    expect(html).toContain('workspace-grid');
    expect(html).toContain('data-testid="execution-status-bar"');
    expect(html).toContain('data-testid="result-panel"');
    expect(html).toContain('data-testid="empty-result-panel"');
    expect(html).toContain('data-testid="history-panel"');
    expect(html).toContain('run-isolated');
    expect(html).toContain('run-leak-both');
    expect(html).toContain('run-leak-transfer-state-only');
    expect(html).toContain('run-missing-expected-key');
    expect(html).toContain('run-unexpected-status');
  });

  it('executes all 5 allowlisted scenarios deterministically without exposing secrets', async () => {
    const runApi = async (scenarioId: string) => {
      const res = await fetch(`${baseUrl}/api/demo/run-scenario`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: baseUrl,
        },
        body: JSON.stringify({ scenarioId }),
      });
      expect(res.status).toBe(200);
      const rawText = await res.text();
      expect(rawText).not.toContain('synthetic-token-a');
      expect(rawText).not.toContain('synthetic-token-b');
      expect(rawText).not.toMatch(/iso_canary_demo-(alice|bob)_[0-9a-f]+/);
      return JSON.parse(rawText) as {
        scenarioId: string;
        syntheticDemo: boolean;
        report: { passed: boolean; findings: Array<{ code: string }> };
        formattedReport: string;
      };
    };

    const isolated = await runApi('isolated');
    expect(isolated.report.passed).toBe(true);
    expect(isolated.report.findings).toEqual([]);
    expect(isolated.formattedReport).toContain('SSR Isolation Report: PASS');

    // Run leak-both twice to verify deterministic FAIL (no User A/User B race condition)
    for (let i = 0; i < 2; i += 1) {
      const leakBoth = await runApi('leak-both');
      expect(leakBoth.report.passed).toBe(false);
      const codes = leakBoth.report.findings.map((f) => f.code);
      expect(codes).toContain('HTML_CANARY_LEAK');
      expect(codes).toContain('TRANSFER_STATE_CANARY_LEAK');
    }

    const leakTsOnly = await runApi('leak-transfer-state-only');
    expect(leakTsOnly.report.passed).toBe(false);
    expect(leakTsOnly.report.findings.map((f) => f.code)).toContain(
      'TRANSFER_STATE_CANARY_LEAK',
    );
    expect(leakTsOnly.report.findings.map((f) => f.code)).not.toContain(
      'HTML_CANARY_LEAK',
    );

    const missingKey = await runApi('missing-expected-key');
    expect(missingKey.report.passed).toBe(false);
    expect(missingKey.report.findings.map((f) => f.code)).toContain(
      'TRANSFER_STATE_KEY_MISSING',
    );

    const badStatus = await runApi('unexpected-status');
    expect(badStatus.report.passed).toBe(false);
    expect(badStatus.report.findings.map((f) => f.code)).toContain(
      'UNEXPECTED_HTTP_STATUS',
    );
  });

  it('rejects unknown scenarioId (400), invalid Content-Type (415), cross-origin Origin (403), and untrusted Host (400)', async () => {
    const badScenario = await fetch(`${baseUrl}/api/demo/run-scenario`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: baseUrl },
      body: JSON.stringify({ scenarioId: 'arbitrary-attack' }),
    });
    expect(badScenario.status).toBe(400);

    const badType = await fetch(`${baseUrl}/api/demo/run-scenario`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain', Origin: baseUrl },
      body: '{"scenarioId":"isolated"}',
    });
    expect(badType.status).toBe(415);

    const badOrigin = await fetch(`${baseUrl}/api/demo/run-scenario`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://evil.example',
      },
      body: JSON.stringify({ scenarioId: 'isolated' }),
    });
    expect(badOrigin.status).toBe(403);

    const badHostStatus = await new Promise<number>((resolveStatus, reject) => {
      const req = httpRequest(
        {
          hostname: '127.0.0.1',
          port,
          path: '/api/demo/run-scenario',
          method: 'POST',
          headers: {
            Host: 'attacker.example',
            'Content-Type': 'application/json',
          },
        },
        (res) => {
          res.resume();
          resolveStatus(res.statusCode ?? 0);
        },
      );
      req.on('error', reject);
      req.write(JSON.stringify({ scenarioId: 'isolated' }));
      req.end();
    });
    expect(badHostStatus).toBe(400);
  });

  it('disables POST /api/demo/run-scenario when NODE_ENV=production', async () => {
    const prodPort = await getFreePort();
    const prodUrl = `http://localhost:${prodPort}`;
    const prodProc = spawn(process.execPath, [serverEntry], {
      env: { ...process.env, PORT: String(prodPort), NODE_ENV: 'production' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    try {
      await waitForServerReady(prodUrl);
      const res = await fetch(`${prodUrl}/api/demo/run-scenario`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: prodUrl },
        body: JSON.stringify({ scenarioId: 'isolated' }),
      });
      expect(res.status).toBe(403);
      const body = (await res.json()) as { error: string };
      expect(body.error).toContain('disabled in production');
    } finally {
      if (!prodProc.killed) {
        prodProc.kill();
      }
    }
  }, 20000);

  it('keeps Node/test-runner dependencies out of browser bundles and emits non-empty CSS', () => {
    const files = readdirSync(browserDistDir);
    const cssFiles = files.filter((f) => f.endsWith('.css'));
    expect(cssFiles.length).toBeGreaterThan(0);
    const cssContent = readFileSync(join(browserDistDir, cssFiles[0]!), 'utf8');
    expect(cssContent.length).toBeGreaterThan(100);

    const jsFiles = files.filter((f) => f.endsWith('.js'));
    expect(jsFiles.length).toBeGreaterThan(0);
    for (const jsFile of jsFiles) {
      const content = readFileSync(join(browserDistDir, jsFile), 'utf8');
      expect(content).not.toContain('createIsolationSuite');
      expect(content).not.toContain('angularTransferState');
      expect(content).not.toContain('node:crypto');
      expect(content).not.toContain('parse5');
    }
  });
});

describe('DashboardComponent state, loading, duplicate-submit guard & history', () => {
  it('updates loading state, prevents duplicate submissions, records history, and handles errors', async () => {
    const component = new DashboardComponent() as unknown as {
      selectedScenarioId: () => string;
      runningScenario: () => string | null;
      latestResult: () => { scenarioId: string; report: { passed: boolean } } | null;
      errorMessage: () => string | null;
      history: () => Array<{
        scenarioId: string;
        passed: boolean;
        findingsCount: number;
        executedAt: string;
      }>;
      passedCount: () => number;
      failedCount: () => number;
      totalFindingsCount: () => number;
      runScenario: (id: string) => Promise<void>;
      inspectHistoryEntry: (entry: unknown) => void;
    };

    let resolveFetch!: (val: Response) => void;
    const pendingFetch = new Promise<Response>((res) => {
      resolveFetch = res;
    });

    const originalFetch = globalThis.fetch;
    const fetchMock = vi.fn(() => pendingFetch);
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    try {
      const firstRun = component.runScenario('isolated');
      expect(component.runningScenario()).toBe('isolated');
      expect(component.selectedScenarioId()).toBe('isolated');

      // Duplicate submission while running is ignored
      await component.runScenario('leak-both');
      expect(fetchMock).toHaveBeenCalledTimes(1);

      resolveFetch(
        new Response(
          JSON.stringify({
            scenarioId: 'isolated',
            title: 'Isolated Multi-User SSR',
            description: 'desc',
            syntheticDemo: true,
            report: {
              passed: true,
              route: '/profile',
              totalRequests: 4,
              userResults: [],
              findings: [],
              disclaimer: 'notice',
            },
            formattedReport: 'SSR Isolation Report: PASS',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );
      await firstRun;

      expect(component.runningScenario()).toBeNull();
      expect(component.latestResult()?.scenarioId).toBe('isolated');
      expect(component.passedCount()).toBe(1);
      expect(component.failedCount()).toBe(0);
      expect(component.history()).toHaveLength(1);
      expect(component.history()[0]?.executedAt.length).toBeGreaterThan(0);

      // Run a second scenario (expected FAIL)
      fetchMock.mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            scenarioId: 'leak-both',
            title: 'Simulated HTML + TransferState Leak',
            description: 'desc',
            syntheticDemo: true,
            report: {
              passed: false,
              route: '/profile',
              totalRequests: 4,
              userResults: [],
              findings: [
                {
                  code: 'HTML_CANARY_LEAK',
                  severity: 'error',
                  route: '/profile',
                  message: 'leaked',
                  observedInUser: 'user-b',
                },
              ],
              disclaimer: 'notice',
            },
            formattedReport: 'SSR Isolation Report: FAIL',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );
      await component.runScenario('leak-both');

      expect(component.latestResult()?.scenarioId).toBe('leak-both');
      expect(component.passedCount()).toBe(1);
      expect(component.failedCount()).toBe(1);
      expect(component.totalFindingsCount()).toBe(1);
      expect(component.history()).toHaveLength(2);
      expect(component.history()[0]?.scenarioId).toBe('leak-both');

      // Inspect previous history entry
      component.inspectHistoryEntry(component.history()[1]);
      expect(component.latestResult()?.scenarioId).toBe('isolated');

      // Error handling preserves last result and surfaces errorMessage
      fetchMock.mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'Disabled in prod' }), {
          status: 403,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
      await component.runScenario('unexpected-status');
      expect(component.errorMessage()).toBe('Disabled in prod');
      expect(component.latestResult()?.scenarioId).toBe('isolated');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
