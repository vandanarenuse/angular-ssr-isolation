import type { CacheValidationOptions, IsolationFinding } from './types.ts';

/**
 * Validates Cache-Control and Vary headers for authenticated SSR responses.
 * Note: This validates HTTP cache directives only; it does not prove internal cache-key safety.
 */
export function validateCacheHeaders(
  route: string,
  userId: string,
  headers: Headers,
  options: CacheValidationOptions,
): IsolationFinding[] {
  const findings: IsolationFinding[] = [];
  const cacheControl = (headers.get('cache-control') ?? '').toLowerCase();

  if (options.expectPrivate) {
    const directives = cacheControl
      .split(',')
      .map((d) => d.trim())
      .filter(Boolean);

    const hasPublic = directives.includes('public');
    const hasSMaxAge = directives.some((d) => d.startsWith('s-maxage'));
    const hasPrivateOrNoStore =
      directives.includes('private') || directives.includes('no-store');

    if (hasPublic || hasSMaxAge || !hasPrivateOrNoStore) {
      findings.push({
        code: 'CACHE_CONTROL_UNSAFE',
        severity: 'error',
        route,
        observedInUser: userId,
        message: `Unsafe or missing Cache-Control for authenticated SSR response (${cacheControl || 'missing'}). Expected private or no-store without public/s-maxage.`,
        details: {
          cacheControl: cacheControl || null,
        },
      });
    }
  }

  if (options.expectedVary && options.expectedVary.length > 0) {
    const varyRaw = headers.get('vary') ?? '';
    const varyTokens = varyRaw
      .split(',')
      .map((v) => v.trim().toLowerCase())
      .filter(Boolean);

    const missing = options.expectedVary.filter(
      (req) => !varyTokens.includes(req.toLowerCase()),
    );

    if (missing.length > 0) {
      findings.push({
        code: 'VARY_HEADER_MISSING',
        severity: 'error',
        route,
        observedInUser: userId,
        message: `Vary header is missing expected header(s): ${missing.join(', ')}.`,
        details: {
          vary: varyRaw || null,
          missing,
        },
      });
    }
  }

  return findings;
}
