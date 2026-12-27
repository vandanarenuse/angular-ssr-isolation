import type { TransferStateParseResult } from './types.ts';

const NG_STATE_REGEX =
  /<script\b[^>]*\bid=["']ng-state["'][^>]*>([\s\S]*?)<\/script>/gi;

/**
 * Extracts and parses Angular's serialized <script id="ng-state"> JSON payload from SSR HTML.
 * Flags duplicate ng-state elements as malformed.
 */
export function extractTransferState(html: string): TransferStateParseResult {
  const matches = [...html.matchAll(NG_STATE_REGEX)];
  if (matches.length === 0) {
    return { status: 'not_found', data: null };
  }

  if (matches.length > 1) {
    return {
      status: 'malformed',
      data: null,
      error: `Duplicate <script id="ng-state"> elements detected (${matches.length}).`,
    };
  }

  const rawJson = (matches[0]?.[1] ?? '').trim();
  if (!rawJson) {
    return {
      status: 'malformed',
      data: null,
      error: 'Empty <script id="ng-state"> element.',
    };
  }

  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      Array.isArray(parsed)
    ) {
      return {
        status: 'malformed',
        data: null,
        error: 'Parsed ng-state payload is not a JSON object.',
      };
    }
    return {
      status: 'ok',
      data: parsed as Record<string, unknown>,
    };
  } catch (err) {
    return {
      status: 'malformed',
      data: null,
      error: err instanceof Error ? err.message : 'Invalid JSON in ng-state.',
    };
  }
}

/**
 * Removes <script id="ng-state"> blocks so HTML body canary checks do not double-count TransferState leaks.
 */
export function stripTransferStateScripts(html: string): string {
  return html.replace(NG_STATE_REGEX, '');
}
