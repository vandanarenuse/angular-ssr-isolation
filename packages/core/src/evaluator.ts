import { validateCacheHeaders } from './cache-validator.js';
import { redactSecret, redactText } from './redact.js';
import type {
  CacheValidationOptions,
  IsolationFinding,
  IsolationPlugin,
  ResponseInspectionContext,
  SyntheticUser,
} from './types.js';

export function collectOtherUserCanaries(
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

const DEFAULT_EXPECTED_STATUS = 200;

export interface EvaluateResponseOptions {
  expectedStatus?: number | readonly number[];
  targetType?: 'http' | 'handler';
}

export function normalizeExpectedStatuses(
  expectedStatus?: number | readonly number[],
): number[] {
  if (expectedStatus === undefined) {
    return [DEFAULT_EXPECTED_STATUS];
  }
  const rawList = Array.isArray(expectedStatus)
    ? expectedStatus
    : [expectedStatus];
  if (rawList.length === 0) {
    throw new RangeError('expectedStatus array must not be empty.');
  }
  const normalized: number[] = [];
  for (const code of rawList) {
    if (
      typeof code !== 'number' ||
      !Number.isInteger(code) ||
      code < 100 ||
      code > 599
    ) {
      throw new RangeError(
        `Invalid HTTP status code in expectedStatus: ${String(code)}. Expected an integer between 100 and 599.`,
      );
    }
    if (!normalized.includes(code)) {
      normalized.push(code);
    }
  }
  return normalized;
}

export function validateHttpStatus(
  route: string,
  userId: string,
  actualStatus: unknown,
  options?: EvaluateResponseOptions,
): IsolationFinding[] {
  const allowed = normalizeExpectedStatuses(options?.expectedStatus);
  const hasValidStatus =
    typeof actualStatus === 'number' && Number.isFinite(actualStatus);

  if (hasValidStatus && allowed.includes(actualStatus)) {
    return [];
  }

  return [
    {
      code: 'UNEXPECTED_HTTP_STATUS',
      severity: 'error',
      route,
      observedInUser: userId,
      message: hasValidStatus
        ? `User "${userId}" received HTTP status ${actualStatus} (expected ${allowed.join(' | ')}).`
        : `User "${userId}" received a response with missing or invalid HTTP status (expected ${allowed.join(' | ')}).`,
      details: {
        expectedStatus: allowed,
        actualStatus: hasValidStatus ? actualStatus : null,
        ...(options?.targetType ? { targetType: options.targetType } : {}),
      },
    },
  ];
}

export function evaluateResponse(
  context: ResponseInspectionContext,
  plugins: readonly IsolationPlugin[],
  cacheCheck?: CacheValidationOptions,
  evaluationOptions?: EvaluateResponseOptions,
): IsolationFinding[] {
  const findings: IsolationFinding[] = [];
  findings.push(
    ...validateHttpStatus(
      context.route,
      context.user.id,
      context.response?.status,
      evaluationOptions,
    ),
  );
  const allSecrets = context.allUsers.flatMap((u) => [
    ...u.canaries,
    ...Object.values(u.headers ?? {}),
    ...Object.values(u.cookies ?? {}),
  ]);

  for (const plugin of plugins) {
    try {
      const pluginFindings = plugin.inspectResponse(context);
      if (!Array.isArray(pluginFindings)) {
        findings.push({
          code: 'PLUGIN_ERROR',
          severity: 'error',
          route: context.route,
          observedInUser: context.user.id,
          message: `Plugin "${plugin.name}" returned a non-array result from inspectResponse.`,
        });
      } else {
        findings.push(...pluginFindings);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      findings.push({
        code: 'PLUGIN_ERROR',
        severity: 'error',
        route: context.route,
        observedInUser: context.user.id,
        message: `Plugin "${plugin.name}" threw during inspectResponse: ${redactText(msg, allSecrets)}`,
      });
    }
  }

  let bodyForHtmlCheck = context.response.body;
  for (const plugin of plugins) {
    if (plugin.transformBodyForHtmlCheck) {
      try {
        const transformed = plugin.transformBodyForHtmlCheck(bodyForHtmlCheck);
        if (typeof transformed === 'string') {
          bodyForHtmlCheck = transformed;
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        findings.push({
          code: 'PLUGIN_ERROR',
          severity: 'error',
          route: context.route,
          observedInUser: context.user.id,
          message: `Plugin "${plugin.name}" threw during transformBodyForHtmlCheck: ${redactText(msg, allSecrets)}`,
        });
      }
    }
  }

  const otherCanaries = collectOtherUserCanaries(
    context.user,
    context.allUsers,
  );
  for (const { ownerId, canary } of otherCanaries) {
    if (bodyForHtmlCheck.includes(canary)) {
      findings.push({
        code: 'HTML_CANARY_LEAK',
        severity: 'error',
        route: context.route,
        violatedUserBoundary: ownerId,
        observedInUser: context.user.id,
        message: `User "${context.user.id}" received HTML containing synthetic canary belonging to "${ownerId}".`,
        details: {
          leakedCanaryFingerprint: redactSecret(canary),
        },
      });
    }
  }

  if (cacheCheck) {
    findings.push(
      ...validateCacheHeaders(
        context.route,
        context.user.id,
        context.response.headers,
        cacheCheck,
      ),
    );
  }

  return findings;
}

export function evaluateAnonymousResponse(
  safeRoute: string,
  anonBody: string,
  users: readonly SyntheticUser[],
): IsolationFinding[] {
  const findings: IsolationFinding[] = [];
  for (const user of users) {
    for (const canary of user.canaries) {
      if (anonBody.includes(canary)) {
        findings.push({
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
  return findings;
}
