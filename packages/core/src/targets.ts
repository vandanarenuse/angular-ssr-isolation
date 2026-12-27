import type {
  ExecutionTarget,
  HandlerExecutionTarget,
  HttpExecutionTarget,
  RequestHandler,
} from './types.js';

const DEFAULT_TIMEOUT_MS = 5000;
const DEFAULT_HANDLER_ORIGIN = 'http://localhost';

export function httpTarget(
  baseUrl: string,
  options?: { timeoutMs?: number; redirect?: RequestRedirect },
): HttpExecutionTarget {
  return {
    kind: 'http',
    baseUrl: baseUrl.replace(/\/+$/, ''),
    timeoutMs: options?.timeoutMs,
    redirect: options?.redirect,
  };
}

export function handlerTarget(
  handler: RequestHandler,
  options?: { baseUrl?: string },
): HandlerExecutionTarget {
  return {
    kind: 'handler',
    handler,
    baseUrl: (options?.baseUrl ?? DEFAULT_HANDLER_ORIGIN).replace(/\/+$/, ''),
  };
}

export function normalizeTarget(
  target: ExecutionTarget | string,
): ExecutionTarget {
  if (typeof target === 'string') {
    return httpTarget(target);
  }
  if (target.kind === 'http') {
    return httpTarget(target.baseUrl, {
      timeoutMs: target.timeoutMs,
      redirect: target.redirect,
    });
  }
  return handlerTarget(target.handler, { baseUrl: target.baseUrl });
}

export async function executeTargetRequest(
  target: ExecutionTarget,
  route: string,
  headers: Record<string, string>,
): Promise<Response> {
  const normalizedPath = route.startsWith('/') ? route : `/${route}`;

  if (target.kind === 'http') {
    const timeoutMs = Math.max(100, target.timeoutMs ?? DEFAULT_TIMEOUT_MS);
    return fetch(`${target.baseUrl}${normalizedPath}`, {
      method: 'GET',
      headers,
      redirect: target.redirect ?? 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    });
  }

  const origin = target.baseUrl ?? DEFAULT_HANDLER_ORIGIN;
  const request = new Request(`${origin}${normalizedPath}`, {
    method: 'GET',
    headers,
  });
  return target.handler(request);
}
