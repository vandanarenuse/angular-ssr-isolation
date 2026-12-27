import { createHash } from 'node:crypto';

const SENSITIVE_HEADER_NAMES = new Set([
  'authorization',
  'cookie',
  'set-cookie',
  'x-api-key',
]);

/**
 * Produces a non-reversible SHA-256 fingerprint of a synthetic canary or secret.
 * Exposes zero characters of the original secret.
 */
export function redactSecret(value: string): string {
  if (!value) {
    return '[REDACTED:empty]';
  }
  const hash = createHash('sha256').update(value).digest('hex').slice(0, 8);
  return `[REDACTED:len=${value.length},sha256=${hash}]`;
}

/**
 * Redacts sensitive HTTP header values while preserving header names.
 */
export function redactHeaders(
  headers: Record<string, string>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, val] of Object.entries(headers)) {
    out[key] = SENSITIVE_HEADER_NAMES.has(key.toLowerCase())
      ? redactSecret(val)
      : val;
  }
  return out;
}

/**
 * Replaces any raw secret/canary strings in text with their redacted fingerprints.
 */
export function redactText(text: string, secrets: readonly string[]): string {
  let sanitized = text;
  for (const secret of secrets) {
    if (secret) {
      sanitized = sanitized.split(secret).join(redactSecret(secret));
    }
  }
  return sanitized;
}

/**
 * Strips query string and hash from a URL before including it in diagnostics.
 */
export function sanitizeRouteForReport(routeOrUrl: string): string {
  const qIndex = routeOrUrl.indexOf('?');
  const hIndex = routeOrUrl.indexOf('#');
  let cut = routeOrUrl.length;
  if (qIndex !== -1) cut = Math.min(cut, qIndex);
  if (hIndex !== -1) cut = Math.min(cut, hIndex);
  return routeOrUrl.slice(0, cut);
}
