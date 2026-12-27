import { describe, expect, it } from 'vitest';
import {
  createCanary,
  createIsolationSuite,
  handlerTarget,
  type IsolationPlugin,
} from '@vandanasrenuse/angular-ssr-isolation-core';
import {
  angularTransferState,
  extractTransferState,
  resolveTransferStateScriptId,
} from '../src/index.js';

describe('@vandanasrenuse/angular-ssr-isolation-angular', () => {
  describe('resolveTransferStateScriptId & extractTransferState (synthetic Angular fixtures)', () => {
    it('defaults to ng-state and supports custom appId and scriptId override', () => {
      expect(resolveTransferStateScriptId()).toBe('ng-state');
      expect(resolveTransferStateScriptId({ appId: 'portal' })).toBe(
        'portal-state',
      );
      expect(
        resolveTransferStateScriptId({ appId: 'portal', scriptId: 'custom' }),
      ).toBe('custom');
    });

    it('parses valid TransferState JSON with Angular \\u003C/\\u002F escapes, nested objects, arrays, and unexpected attributes', () => {
      const html = `<!doctype html><html><body>
        <app-root></app-root>
        <script nonce="abc123" data-custom="x" id='ng-state' type="application/json">
          {"\\u002Fapi\\u002Fprofile":{"user":"alice","tags":["a","b"],"nested":{"html":"\\u003Cb\\u003Ehi\\u003C\\u002Fb\\u003E"}}}
        </script>
      </body></html>`;

      const res = extractTransferState(html);
      expect(res.status).toBe('ok');
      expect(res.scriptId).toBe('ng-state');
      expect(res.data?.['/api/profile']).toEqual({
        user: 'alice',
        tags: ['a', 'b'],
        nested: { html: '<b>hi</b>' },
      });
    });

    it('supports legacy Angular HTML-escaped entities (&q;, &a;, &l;, &g;)', () => {
      const html = `<script id="ng-state" type="application/json">{&q;key&q;:&q;a&a;b&q;}</script>`;
      const res = extractTransferState(html);
      expect(res.status).toBe('ok');
      expect(res.data).toEqual({ key: 'a&b' });
    });

    it('handles missing, empty, malformed JSON, non-object JSON, and duplicate scripts', () => {
      expect(extractTransferState('<html><body></body></html>').status).toBe(
        'not_found',
      );

      const empty = extractTransferState('<script id="ng-state">  </script>');
      expect(empty.status).toBe('malformed');
      expect(empty.error).toContain('Empty');

      const badJson = extractTransferState(
        '<script id="ng-state">{not-valid</script>',
      );
      expect(badJson.status).toBe('malformed');

      const arrayJson = extractTransferState(
        '<script id="ng-state">[1,2,3]</script>',
      );
      expect(arrayJson.status).toBe('malformed');

      const dup = extractTransferState(
        '<script id="ng-state">{}</script><script id="ng-state">{}</script>',
      );
      expect(dup.status).toBe('malformed');
      expect(dup.error).toContain('Duplicate');
    });
  });

  describe('angularTransferState plugin integration with Core', () => {
    it('detects TransferState-only canary leaks without duplicating HTML_CANARY_LEAK', async () => {
      const canaryA1 = createCanary('a-email');
      const canaryA2 = createCanary('a-ssn');
      const canaryB = createCanary('b-email');

      const target = handlerTarget((req) => {
        const isA = (req.headers.get('authorization') ?? '').includes('token-a');
        const tsPayload = JSON.stringify({
          'Éµhttp-client|GET|/api/me': isA
            ? { email: canaryA1, nested: [canaryA2] }
            : { email: canaryB, leaked: canaryA2 },
        });
        const bodyMarker = isA ? canaryA1 : canaryB;
        return new Response(
          `<html><body><p>${bodyMarker}</p><script id="ng-state" type="application/json">${tsPayload}</script></body></html>`,
          {
            headers: {
              'cache-control': 'private, no-store',
              vary: 'Authorization',
            },
          },
        );
      });

      const suite = createIsolationSuite({
        target,
        concurrency: 2,
        rounds: 1,
        plugins: [angularTransferState()],
      });

      const report = await suite.run('/account', {
        users: [
          {
            id: 'user-a',
            headers: { Authorization: 'Bearer token-a' },
            canaries: [canaryA1, canaryA2],
          },
          {
            id: 'user-b',
            headers: { Authorization: 'Bearer token-b' },
            canaries: [canaryB],
          },
        ],
        cacheCheck: { expectPrivate: true, expectedVary: ['Authorization'] },
      });

      expect(report.passed).toBe(false);
      expect(
        report.findings.some(
          (f) =>
            f.code === 'TRANSFER_STATE_CANARY_LEAK' &&
            f.violatedUserBoundary === 'user-a' &&
            f.observedInUser === 'user-b',
        ),
      ).toBe(true);
      expect(
        report.findings.some((f) => f.code === 'HTML_CANARY_LEAK'),
      ).toBe(false);

      const serialized = JSON.stringify(report);
      expect(serialized).not.toContain(canaryA1);
      expect(serialized).not.toContain(canaryA2);
      expect(serialized).not.toContain('token-a');
    });

    it('inspects multiple Angular apps on the same page and coexists with other plugins', async () => {
      const canaryA = createCanary('alice-widget');
      const canaryB = createCanary('bob-widget');

      const extraPlugin: IsolationPlugin = {
        name: 'custom-header-audit',
        inspectResponse: (ctx) =>
          ctx.response.headers.get('x-debug-user') === 'user-a' &&
          ctx.user.id === 'user-b'
            ? [
                {
                  code: 'DEBUG_HEADER_LEAK',
                  severity: 'error',
                  route: ctx.route,
                  violatedUserBoundary: 'user-a',
                  observedInUser: 'user-b',
                  message: 'Debug header leaked',
                },
              ]
            : [],
      };

      const target = handlerTarget((req) => {
        const isA = (req.headers.get('cookie') ?? '').includes('sid=a');
        return new Response(
          `<html><body>
            <script id="shell-state" type="application/json">${JSON.stringify({ ok: true })}</script>
            <script id="widget-state" type="application/json">${JSON.stringify({ marker: canaryA })}</script>
          </body></html>`,
          {
            headers: {
              'cache-control': 'private, no-store',
              'x-debug-user': isA ? 'user-a' : 'user-a',
            },
          },
        );
      });

      const suite = createIsolationSuite({
        target,
        concurrency: 2,
        rounds: 1,
        plugins: [
          angularTransferState({ appIds: ['shell', 'widget'] }),
          extraPlugin,
        ],
      });

      const report = await suite.run('/multi', {
        users: [
          { id: 'user-a', cookies: { sid: 'a' }, canaries: [canaryA] },
          { id: 'user-b', cookies: { sid: 'b' }, canaries: [canaryB] },
        ],
      });

      expect(report.passed).toBe(false);
      expect(
        report.findings.some((f) => f.code === 'TRANSFER_STATE_CANARY_LEAK'),
      ).toBe(true);
      expect(
        report.findings.some((f) => f.code === 'DEBUG_HEADER_LEAK'),
      ).toBe(true);
    });

    it('reports malformed TransferState safely without exposing raw secrets', async () => {
      const canaryA = createCanary('secret-a');
      const target = handlerTarget(
        () =>
          new Response(
            `<html><body><script id="ng-state">{bad:${canaryA}</script></body></html>`,
          ),
      );

      const suite = createIsolationSuite({
        target,
        concurrency: 1,
        rounds: 1,
        plugins: [angularTransferState()],
      });

      const report = await suite.run('/broken', {
        users: [{ id: 'user-a', canaries: [canaryA] }],
      });

      const malformed = report.findings.find(
        (f) => f.code === 'TRANSFER_STATE_MALFORMED',
      );
      expect(malformed).toBeDefined();
      expect(malformed?.severity).toBe('warning');
      expect(JSON.stringify(report)).not.toContain(canaryA);
    });
  });
});
