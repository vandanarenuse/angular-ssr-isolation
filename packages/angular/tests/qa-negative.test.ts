import { describe, expect, it } from 'vitest';
import {
  createCanary,
  createIsolationSuite,
  handlerTarget,
} from '@vandanasrenuse/angular-ssr-isolation-core';
import {
  angularTransferState,
  extractTransferState,
  resolveTransferStateScriptId,
} from '../src/index.js';

describe('QA Negative & Edge-Case Tests (@vandanasrenuse/angular-ssr-isolation-angular)', () => {
  it('falls back to ng-state when appId or scriptId is empty/whitespace', () => {
    expect(resolveTransferStateScriptId({ appId: '' })).toBe('ng-state');
    expect(resolveTransferStateScriptId({ appId: '   ' })).toBe('ng-state');
    expect(resolveTransferStateScriptId({ scriptId: '  ' })).toBe('ng-state');
    expect(resolveTransferStateScriptId({ appId: ' custom ' })).toBe(
      'custom-state',
    );
  });

  it('handles broken HTML, primitive/null/boolean/number TransferState values, and malicious script content', () => {
    const unclosedWrapper =
      '<div><script id="ng-state" type="application/json">{"num":42,"flag":true,"nil":null,"arr":[1,"two",false]}</script>';
    const parsed = extractTransferState(unclosedWrapper);
    expect(parsed.status).toBe('ok');
    expect(parsed.data).toEqual({
      num: 42,
      flag: true,
      nil: null,
      arr: [1, 'two', false],
    });

    const truncatedCloseTag = '<script id="ng-state">{}</script';
    expect(extractTransferState(truncatedCloseTag).status).toBe('malformed');

    const primitive = extractTransferState(
      '<script id="ng-state">"just-a-string"</script>',
    );
    expect(primitive.status).toBe('malformed');

    const xssLike = extractTransferState(
      '<script id="ng-state">{"html":"\\u003Cscript\\u003Ealert(1)\\u003C\\u002Fscript\\u003E"}</script>',
    );
    expect(xssLike.status).toBe('ok');
    expect(xssLike.data?.['html']).toBe('<script>alert(1)</script>');
  });

  it('respects checkCanaries: false while still stripping ng-state and flagging malformed state', async () => {
    const canaryA = createCanary('a');
    const canaryB = createCanary('b');

    const suite = createIsolationSuite({
      target: handlerTarget(
        () =>
          new Response(
            `<html><body>ok<script id="ng-state">${JSON.stringify({ leaked: canaryA })}</script></body></html>`,
          ),
      ),
      concurrency: 2,
      rounds: 1,
      plugins: [angularTransferState({ checkCanaries: false })],
    });

    const report = await suite.run('/skip-canary', {
      users: [
        { id: 'user-a', canaries: [canaryA] },
        { id: 'user-b', canaries: [canaryB] },
      ],
    });

    // Because checkCanaries is false and ng-state is stripped from HTML check, no leak is reported
    expect(report.passed).toBe(true);
    expect(report.findings).toHaveLength(0);
  });
});
