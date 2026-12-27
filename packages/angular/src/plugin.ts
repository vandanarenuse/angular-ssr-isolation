import {
  collectOtherUserCanaries,
  redactSecret,
  redactText,
  type IsolationFinding,
  type IsolationPlugin,
  type ResponseInspectionContext,
} from '@vandanasrenuse/angular-ssr-isolation-core';
import {
  extractTransferState,
  resolveTransferStateScriptId,
  stripTransferStateScripts,
} from './transfer-state.js';
import type { AngularTransferStatePluginOptions } from './types.js';

function resolveScriptIds(
  options?: AngularTransferStatePluginOptions,
): string[] {
  const ids = new Set<string>();
  if (options?.scriptIds) {
    for (const id of options.scriptIds) ids.add(id);
  }
  if (options?.appIds) {
    for (const appId of options.appIds) {
      ids.add(resolveTransferStateScriptId({ appId }));
    }
  }
  if (ids.size === 0 || options?.appId || options?.scriptId) {
    ids.add(resolveTransferStateScriptId(options));
  }
  return [...ids];
}

/**
 * Core IsolationPlugin for inspecting Angular TransferState (<script id="...-state">).
 */
export function angularTransferState(
  options?: AngularTransferStatePluginOptions,
): IsolationPlugin {
  const scriptIds = resolveScriptIds(options);
  const checkCanaries = options?.checkCanaries ?? true;

  return {
    name: 'angular-transfer-state',

    transformBodyForHtmlCheck(body: string): string {
      return stripTransferStateScripts(body, scriptIds);
    },

    inspectResponse(context: ResponseInspectionContext): IsolationFinding[] {
      const findings: IsolationFinding[] = [];
      const allSecrets = context.allUsers.flatMap((u) => [
        ...u.canaries,
        ...Object.values(u.headers ?? {}),
        ...Object.values(u.cookies ?? {}),
      ]);
      const otherCanaries = collectOtherUserCanaries(
        context.user,
        context.allUsers,
      );

      for (const scriptId of scriptIds) {
        const result = extractTransferState(context.response.body, {
          scriptId,
        });

        if (result.status === 'malformed') {
          findings.push({
            code: 'TRANSFER_STATE_MALFORMED',
            severity: 'warning',
            route: context.route,
            observedInUser: context.user.id,
            message: `Malformed <script id="${scriptId}"> payload: ${redactText(result.error ?? 'unknown', allSecrets)}`,
          });
          continue;
        }

        if (checkCanaries && result.status === 'ok' && result.data) {
          const serialized = JSON.stringify(result.data);
          for (const { ownerId, canary } of otherCanaries) {
            if (serialized.includes(canary)) {
              findings.push({
                code: 'TRANSFER_STATE_CANARY_LEAK',
                severity: 'error',
                route: context.route,
                violatedUserBoundary: ownerId,
                observedInUser: context.user.id,
                message: `User "${context.user.id}" received TransferState (${scriptId}) containing synthetic canary belonging to "${ownerId}".`,
                details: {
                  scriptId,
                  leakedCanaryFingerprint: redactSecret(canary),
                },
              });
            }
          }
        }
      }

      return findings;
    },
  };
}
