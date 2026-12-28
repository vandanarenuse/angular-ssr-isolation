import {
  evaluateAnonymousResponse,
  evaluateResponse,
  normalizeExpectedStatuses,
} from './evaluator.js';
import { redactText, sanitizeRouteForReport } from './redact.js';
import { executeTargetRequest, normalizeTarget } from './targets.js';
import type {
  IsolationFinding,
  IsolationReport,
  IsolationSuiteOptions,
  RunScenarioOptions,
  SyntheticUser,
  UserExecutionSummary,
} from './types.js';

const DISCLAIMER =
  'Scope Notice: Passing this isolation test verifies only the tested route, concurrency pattern, HTTP headers, and synthetic canary markers. It does not prove complete application security.';

function buildRequestHeaders(user: SyntheticUser): Record<string, string> {
  const headers: Record<string, string> = { ...(user.headers ?? {}) };
  if (user.cookies && Object.keys(user.cookies).length > 0) {
    headers['cookie'] = Object.entries(user.cookies)
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
  }
  return headers;
}

function collectSecrets(users: readonly SyntheticUser[]): string[] {
  return users.flatMap((u) => [
    ...u.canaries,
    ...Object.values(u.headers ?? {}),
    ...Object.values(u.cookies ?? {}),
  ]);
}

export interface IsolationSuite {
  run(route: string, scenario: RunScenarioOptions): Promise<IsolationReport>;
}

function assertPositiveInteger(value: number, name: string): number {
  if (!Number.isFinite(value) || value < 1) {
    throw new RangeError(`${name} must be a finite number >= 1.`);
  }
  return Math.floor(value);
}

export function createIsolationSuite(
  options: IsolationSuiteOptions,
): IsolationSuite {
  const target = normalizeTarget(options.target);
  const concurrency = assertPositiveInteger(
    options.concurrency ?? 4,
    'concurrency',
  );
  const rounds = assertPositiveInteger(options.rounds ?? 3, 'rounds');
  const plugins = options.plugins ?? [];

  async function executeSingleRequest(
    route: string,
    user: SyntheticUser,
    allUsers: readonly SyntheticUser[],
    scenario: RunScenarioOptions,
    allSecrets: readonly string[],
  ): Promise<IsolationFinding[]> {
    const safeRoute = sanitizeRouteForReport(route);

    let response: Response;
    let body: string;
    try {
      response = await executeTargetRequest(
        target,
        route,
        buildRequestHeaders(user),
      );
      body = await response.text();
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : String(err);
      return [
        {
          code: 'HTTP_REQUEST_ERROR',
          severity: 'error',
          route: safeRoute,
          observedInUser: user.id,
          message: `Request failed: ${redactText(rawMsg, allSecrets)}`,
        },
      ];
    }

    return evaluateResponse(
      {
        route: safeRoute,
        user,
        allUsers,
        response: {
          status: response.status,
          headers: response.headers,
          body,
        },
      },
      plugins,
      scenario.cacheCheck,
      {
        expectedStatus: scenario.expectedStatus,
        targetType: target.kind,
      },
    );
  }

  return {
    async run(
      route: string,
      scenario: RunScenarioOptions,
    ): Promise<IsolationReport> {
      if (!scenario.users || scenario.users.length === 0) {
        throw new Error(
          'Isolation scenario requires at least one synthetic user.',
        );
      }
      normalizeExpectedStatuses(scenario.expectedStatus);

      const safeRoute = sanitizeRouteForReport(route);
      const allSecrets = collectSecrets(scenario.users);
      const allFindings: IsolationFinding[] = [];
      const counts = new Map<string, number>();

      for (const u of scenario.users) {
        if (!u.id || !u.id.trim()) {
          throw new Error('Each synthetic user must have a non-empty id.');
        }
        if (counts.has(u.id)) {
          throw new Error(`Duplicate synthetic user id: "${u.id}".`);
        }
        counts.set(u.id, 0);
      }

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
            return executeSingleRequest(
              route,
              user,
              scenario.users,
              scenario,
              allSecrets,
            );
          }),
        );
        for (const f of batchResults) {
          allFindings.push(...f);
        }
      }

      if (scenario.cacheCheck?.verifyAnonymousFollowUp) {
        totalRequests++;
        try {
          const anonRes = await executeTargetRequest(target, route, {});
          const anonBody = await anonRes.text();
          allFindings.push(
            ...evaluateAnonymousResponse(safeRoute, anonBody, scenario.users),
          );
        } catch (err) {
          const rawMsg = err instanceof Error ? err.message : String(err);
          allFindings.push({
            code: 'HTTP_REQUEST_ERROR',
            severity: 'error',
            route: safeRoute,
            observedInUser: 'anonymous',
            message: `Anonymous follow-up request failed: ${redactText(rawMsg, allSecrets)}`,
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
        route: safeRoute,
        totalRequests,
        userResults,
        findings: allFindings,
        disclaimer: DISCLAIMER,
      };
    },
  };
}
