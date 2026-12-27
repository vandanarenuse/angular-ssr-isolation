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

export function evaluateResponse(
  context: ResponseInspectionContext,
  plugins: readonly IsolationPlugin[],
  cacheCheck?: CacheValidationOptions,
): IsolationFinding[] {
  const findings: IsolationFinding[] = [];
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
