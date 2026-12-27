import { validateCacheHeaders } from './cache-validator.ts';
import { redactSecret, redactText, sanitizeRouteForReport } from './redact.ts';
import {
  extractTransferState,
  stripTransferStateScripts,
} from './transfer-state.ts';
import type {
  IsolationFinding,
  IsolationReport,
  IsolationSuiteOptions,
  RunScenarioOptions,
  SyntheticUser,
  UserExecutionSummary,
} from './types.ts';

const DISCLAIMER =
  'POC Scope Notice: Passing this isolation test verifies only the tested route, concurrency pattern, HTTP headers, and synthetic canary markers. It does not prove complete application security.';

function buildRequestHeaders(user: SyntheticUser): Record<string, string> {
  const headers: Record<string, string> = { ...(user.headers ?? {}) };
  if (user.cookies && Object.keys(user.cookies).length > 0) {
    headers['cookie'] = Object.entries(user.cookies)
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
  }
  return headers;
}

function collectOtherUserCanaries(
  currentUser: SyntheticUser,
  allUsers: readonly SyntheticUser[],
): Array<{ ownerId: string; canary: string }> {
  const list: Array<{ ownerId: string; canary: string }> = [];
  for (const other of allUsers) {
    if (other.id === currentUser.id) continue;
    for (const canary of other.canaries) {
      list.push({ ownerId: other.id, canary });
    }
  }
  return list;
}

export function createIsolationSuite(options: IsolationSuiteOptions) {
  const baseUrl = options.target.replace(/\/+$/, '');
  const concurrency = Math.max(1, options.concurrency ?? 4);
  const rounds = Math.max(1, options.rounds ?? 3);
  const timeoutMs = Math.max(100, options.timeoutMs ?? 5000);
  const inspectTransferState = options.inspectTransferState ?? true;

  async function executeSingleRequest(
    route: string,
    user: SyntheticUser,
    allUsers: readonly SyntheticUser[],
    scenario: RunScenarioOptions,
  ): Promise<IsolationFinding[]> {
    const findings: IsolationFinding[] = [];
    const safeRoute = sanitizeRouteForReport(route);
    const url = `${baseUrl}${route.startsWith('/') ? route : `/${route}`}`;
    const allSecrets = allUsers.flatMap((u) => [
      ...u.canaries,
      ...Object.values(u.headers ?? {}),
      ...Object.values(u.cookies ?? {}),
    ]);

    let response: Response;
    let html: string;
    try {
      response = await fetch(url, {
        method: 'GET',
        headers: buildRequestHeaders(user),
        signal: AbortSignal.timeout(timeoutMs),
      });
      html = await response.text();
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : String(err);
      findings.push({
        code: 'HTTP_REQUEST_ERROR',
        severity: 'error',
        route: safeRoute,
        observedInUser: user.id,
        message: `HTTP request failed: ${redactText(rawMsg, allSecrets)}`,
      });
      return findings;
    }

    const otherCanaries = collectOtherUserCanaries(user, allUsers);

    // 1. TransferState (<script id="ng-state">) inspection
    if (inspectTransferState) {
      const ts = extractTransferState(html);
      if (ts.status === 'malformed') {
        findings.push({
          code: 'TRANSFER_STATE_MALFORMED',
          severity: 'warning',
          route: safeRoute,
          observedInUser: user.id,
          message: `Malformed <script id="ng-state"> payload: ${redactText(ts.error ?? 'unknown', allSecrets)}`,
        });
      } else if (ts.status === 'ok' && ts.data) {
        const serializedTs = JSON.stringify(ts.data);
        for (const { ownerId, canary } of otherCanaries) {
          if (serializedTs.includes(canary)) {
            findings.push({
              code: 'TRANSFER_STATE_CANARY_LEAK',
              severity: 'error',
              route: safeRoute,
              violatedUserBoundary: ownerId,
              observedInUser: user.id,
              message: `User "${user.id}" received TransferState containing synthetic canary belonging to "${ownerId}".`,
              details: {
                leakedCanaryFingerprint: redactSecret(canary),
              },
            });
          }
        }
      }
    }

    // 2. HTML body canary inspection (excluding ng-state script so leaks are not double-counted)
    const htmlWithoutNgState = inspectTransferState
      ? stripTransferStateScripts(html)
      : html;
    for (const { ownerId, canary } of otherCanaries) {
      if (htmlWithoutNgState.includes(canary)) {
        findings.push({
          code: 'HTML_CANARY_LEAK',
          severity: 'error',
          route: safeRoute,
          violatedUserBoundary: ownerId,
          observedInUser: user.id,
          message: `User "${user.id}" received HTML containing synthetic canary belonging to "${ownerId}".`,
          details: {
            leakedCanaryFingerprint: redactSecret(canary),
          },
        });
      }
    }

    // 3. Cache-Control & Vary validation
    if (scenario.cacheCheck) {
      findings.push(
        ...validateCacheHeaders(
          safeRoute,
          user.id,
          response.headers,
          scenario.cacheCheck,
        ),
      );
    }

    return findings;
  }

  return {
    async run(
      route: string,
      scenario: RunScenarioOptions,
    ): Promise<IsolationReport> {
      const allFindings: IsolationFinding[] = [];
      const counts = new Map<string, number>();
      for (const u of scenario.users) {
        counts.set(u.id, 0);
      }

      // Build concurrent task queue across rounds * users
      const queue: SyntheticUser[] = [];
      for (let r = 0; r < rounds; r++) {
        for (const u of scenario.users) {
          queue.push(u);
        }
      }

      let totalRequests = 0;
      for (let i = 0; i < queue.length; i += concurrency) {
        const batch = queue.slice(i, i + concurrency);
        const batchResults = await Promise.all(
          batch.map((user) => {
            totalRequests++;
            counts.set(user.id, (counts.get(user.id) ?? 0) + 1);
            return executeSingleRequest(route, user, scenario.users, scenario);
          }),
        );
        for (const f of batchResults) {
          allFindings.push(...f);
        }
      }

      // Optional anonymous follow-up check for shared-response leakage
      if (scenario.cacheCheck?.verifyAnonymousFollowUp) {
        totalRequests++;
        const safeRoute = sanitizeRouteForReport(route);
        const url = `${baseUrl}${route.startsWith('/') ? route : `/${route}`}`;
        try {
          const anonRes = await fetch(url, {
            method: 'GET',
            signal: AbortSignal.timeout(timeoutMs),
          });
          const anonHtml = await anonRes.text();
          for (const user of scenario.users) {
            for (const canary of user.canaries) {
              if (anonHtml.includes(canary)) {
                allFindings.push({
                  code: 'ANONYMOUS_SHARED_RESPONSE_LEAK',
                  severity: 'error',
                  route: safeRoute,
                  violatedUserBoundary: user.id,
                  observedInUser: 'anonymous',
                  message: `Anonymous follow-up request received synthetic canary belonging to "${user.id}".`,
                  details: {
                    leakedCanaryFingerprint: redactSecret(canary),
                  },
                });
              }
            }
          }
        } catch (err) {
          allFindings.push({
            code: 'HTTP_REQUEST_ERROR',
            severity: 'error',
            route: safeRoute,
            observedInUser: 'anonymous',
            message: `Anonymous follow-up request failed: ${err instanceof Error ? err.message : String(err)}`,
          });
        }
      }

      const userResults: UserExecutionSummary[] = scenario.users.map((u) => {
        const userErrors = allFindings.filter(
          (f) => f.observedInUser === u.id && f.severity === 'error',
        );
        return {
          userId: u.id,
          status: userErrors.length === 0 ? 'PASS' : 'FAIL',
          requestsSent: counts.get(u.id) ?? 0,
          findingsCount: userErrors.length,
        };
      });

      const hasErrors = allFindings.some((f) => f.severity === 'error');

      return {
        passed: !hasErrors,
        route,
        totalRequests,
        userResults,
        findings: allFindings,
        disclaimer: DISCLAIMER,
      };
    },
  };
}
