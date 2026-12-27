import { parse, type DefaultTreeAdapterTypes } from 'parse5';
import type {
  TransferStateExtractResult,
  TransferStateOptions,
} from './types.js';

type Element = DefaultTreeAdapterTypes.Element;
type Node = DefaultTreeAdapterTypes.Node;

const DEFAULT_APP_ID = 'ng';

/**
 * Resolves the TransferState script element ID from Angular's APP_ID convention (`${appId}-state`).
 */
export function resolveTransferStateScriptId(
  options?: TransferStateOptions,
): string {
  const explicit = options?.scriptId?.trim();
  if (explicit) {
    return explicit;
  }
  const appId = options?.appId?.trim() || DEFAULT_APP_ID;
  return `${appId}-state`;
}

function isElement(node: Node): node is Element {
  return 'tagName' in node;
}

function getAttr(el: Element, name: string): string | undefined {
  const lower = name.toLowerCase();
  return el.attrs.find((a) => a.name.toLowerCase() === lower)?.value;
}

function getTextContent(el: Element): string {
  let text = '';
  for (const child of el.childNodes) {
    if (child.nodeName === '#text' && 'value' in child) {
      text += child.value;
    }
  }
  return text;
}

function findMatchingScripts(html: string, scriptId: string): Element[] {
  const doc = parse(html, { sourceCodeLocationInfo: true });
  const matches: Element[] = [];

  function walk(node: Node): void {
    if (isElement(node)) {
      if (
        node.tagName.toLowerCase() === 'script' &&
        getAttr(node, 'id') === scriptId
      ) {
        matches.push(node);
      }
    }
    if ('childNodes' in node && Array.isArray(node.childNodes)) {
      for (const child of node.childNodes) {
        walk(child);
      }
    }
  }

  walk(doc);
  return matches;
}

function unescapeLegacyAngularEntities(text: string): string {
  return text
    .replace(/&q;/g, '"')
    .replace(/&s;/g, "'")
    .replace(/&l;/g, '<')
    .replace(/&g;/g, '>')
    .replace(/&a;/g, '&');
}

function parseTransferStateJson(rawJson: string): unknown {
  try {
    return JSON.parse(rawJson);
  } catch (primaryErr) {
    if (/&[qaslg];/.test(rawJson)) {
      return JSON.parse(unescapeLegacyAngularEntities(rawJson));
    }
    throw primaryErr;
  }
}

/**
 * Extracts and parses Angular's serialized TransferState JSON from SSR HTML using parse5.
 */
export function extractTransferState(
  html: string,
  options?: TransferStateOptions,
): TransferStateExtractResult {
  const scriptId = resolveTransferStateScriptId(options);
  const matches = findMatchingScripts(html, scriptId);

  if (matches.length === 0) {
    return { status: 'not_found', scriptId, data: null };
  }

  if (matches.length > 1) {
    return {
      status: 'malformed',
      scriptId,
      data: null,
      error: `Duplicate <script id="${scriptId}"> elements detected (${matches.length}).`,
    };
  }

  const rawJson = getTextContent(matches[0]!).trim();
  if (!rawJson) {
    return {
      status: 'malformed',
      scriptId,
      data: null,
      error: `Empty <script id="${scriptId}"> element.`,
    };
  }

  try {
    const parsed: unknown = parseTransferStateJson(rawJson);
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      Array.isArray(parsed)
    ) {
      return {
        status: 'malformed',
        scriptId,
        data: null,
        error: `Parsed ${scriptId} payload is not a JSON object.`,
      };
    }
    return {
      status: 'ok',
      scriptId,
      data: parsed as Record<string, unknown>,
    };
  } catch (err) {
    return {
      status: 'malformed',
      scriptId,
      data: null,
      error:
        err instanceof Error ? err.message : `Invalid JSON in ${scriptId}.`,
    };
  }
}

/**
 * Removes matching TransferState <script> elements using parse5 source offsets.
 */
export function stripTransferStateScripts(
  html: string,
  scriptIds: readonly string[],
): string {
  const ranges: Array<{ start: number; end: number }> = [];
  for (const id of scriptIds) {
    for (const el of findMatchingScripts(html, id)) {
      const loc = el.sourceCodeLocation;
      if (loc && typeof loc.startOffset === 'number' && typeof loc.endOffset === 'number') {
        ranges.push({ start: loc.startOffset, end: loc.endOffset });
      }
    }
  }

  if (ranges.length === 0) {
    return html;
  }

  ranges.sort((a, b) => b.start - a.start);
  let result = html;
  for (const { start, end } of ranges) {
    result = result.slice(0, start) + result.slice(end);
  }
  return result;
}
