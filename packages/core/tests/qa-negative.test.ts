import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import {
  createCanary,
  createIsolationSuite,
  handlerTarget,
  httpTarget,
  redactHeaders,
  redactSecret,
  redactText,
  sanitizeRouteForReport,
  validateCacheHeaders,
  type IsolationPlugin,
} from '../src/index.js';

describe('QA Negative, Edge-Case & Concurrency Tests (@vandanasrenuse/angular-ssr-isolation-core)', () => {
  describe('Canary generation negative & edge cases', () => {
    it('handles empty, very long, special, Unicode, and non-string labels safely', () => {
      const empty = createCanary('');
      expect(empty).toMatch(/^iso_canary_marker_[0-9a-f]{24}$/);

      const longLabel = 'a'.repeat(5000);
      const longCanary = createCanary(longLabel);
      expect(longCanary.length).toBeLessThan(90);

      const unicode = createCanary('Ã¼ser-ðŸ”-email!!');
      expect(unicode).toMatch(/^iso_canary_[a-z0-9_-]+_[0-9a-f]{24}$/);

      const nonString = createCanary(null as unknown as string);
      expect(nonString).toMatch(/^iso_canary_marker_[0-9a-f]{24}$/);
    });
  });

  describe('Redaction negative & edge cases', () => {
    it('handles empty secrets, Unicode secrets, multiple secrets, and URL fragments', () => {
      expect(redactSecret('')).toBe('[REDACTED:empty]');

      const unicodeSecret = 'ç§˜å¯†-token-ðŸ”‘-999';
      const fp = redactSecret(unicodeSecret);
      expect(fp).not.toContain('ç§˜å¯†');
      expect(fp).not.toContain('999');
      expect(fp).toMatch(/^\[REDACTED:len=\d+,sha256=[0-9a-f]{8}\]$/);

      const s1 = 'secret-one-xyz';
      const s2 = 'secret-two-abc';
      const redacted = redactText(`Leak ${s1} and ${s2} and ${s1}`, [
        s1,
        s2,
        '',
      ]);
      expect(redacted).not.toContain(s1);
      expect(redacted).not.toContain(s2);

      const hdrs = redactHeaders({
        'X-Api-Key': 'api-key-12345',
        'Set-Cookie': 'sid=abc; HttpOnly',
      });
      expect(hdrs['X-Api-Key']).not.toContain('api-key-12345');
      expect(hdrs['Set-Cookie']).not.toContain('abc');

      expect(sanitizeRouteForReport('/a#frag?q=1')).toBe('/a');
      expect(sanitizeRouteForReport('/plain')).toBe('/plain');
    });
  });

  describe('Cache validation negative & edge cases', () => {
    it('flags missing Cache-Control, s-maxage, duplicate/invalid directives, and wildcard Vary: *', () => {
      const missing = new Headers();
      expect(
        validateCacheHeaders('/r', 'u1', missing, {
          expectPrivate: true,
          expectedVary: ['Cookie'],
        }).map((f) => f.code),
      ).toEqual(['CACHE_CONTROL_UNSAFE', 'VARY_HEADER_MISSING']);

      const sMaxAge = new Headers({ 'cache-control': 'private, s-maxage=60' });
      expect(
        validateCacheHeaders('/r', 'u1', sMaxAge, { expectPrivate: true })[0]
          ?.code,
      ).toBe('CACHE_CONTROL_UNSAFE');

      const wildcardVary = new Headers({
        'cache-control': 'private, no-store',
        vary: '*',
      });
      expect(
        validateCacheHeaders('/r', 'u1', wildcardVary, {
          expectedVary: ['Cookie'],
        })[0]?.code,
      ).toBe('VARY_HEADER_MISSING');

      const validNoStore = new Headers({
        'cache-control': 'NO-STORE, PRIVATE, private',
        vary: 'Accept-Encoding, Cookie, Authorization',
      });
      expect(
        validateCacheHeaders('/r', 'u1', validNoStore, {
          expectPrivate: true,
          expectedVary: ['cookie', 'authorization'],
        }),
      ).toHaveLength(0);
    });
  });

  describe('Execution targets, error handling & validation', () => {
    it('rejects NaN/non-finite/zero concurrency and rounds, empty users, and duplicate user ids', async () => {
      expect(() =>
        createIsolationSuite({
          target: 'http://localhost',
          concurrency: Number.NaN,
        }),
      ).toThrow(RangeError);

      expect(() =>
        createIsolationSuite({
          target: 'http://localhost',
          rounds: 0,
        }),
      ).toThrow(RangeError);

      const suite = createIsolationSuite({
        target: handlerTarget(() => new Response('ok')),
      });

      await expect(suite.run('/x', { users: [] })).rejects.toThrow(
        /at least one synthetic user/i,
      );
      await expect(
        suite.run('/x', { users: [{ id: '  ', canaries: [] }] }),
      ).rejects.toThrow(/non-empty id/i);
      await expect(
        suite.run('/x', {
          users: [
            { id: 'dup', canaries: [] },
            { id: 'dup', canaries: [] },
          ],
        }),
      ).rejects.toThrow(/Duplicate synthetic user id/i);
    });

    it('handles HTTP 400/401/403/404/500/503, empty/large/non-JSON bodies, handler throws, and invalid returns', async () => {
      const statuses = [400, 401, 403, 404, 500, 503];
      for (const status of statuses) {
        const suite = createIsolationSuite({
          target: handlerTarget(() => new Response('', { status })),
          concurrency: 2,
          rounds: 1,
        });
        const report = await suite.run('/status-test', {
          users: [
            { id: 'u1', canaries: [createCanary('u1')] },
            { id: 'u2', canaries: [createCanary('u2')] },
          ],
          expectedStatus: status,
        });
        expect(report.passed).toBe(true);
      }

      // Large body (100 KB)
      const bigBody = 'x'.repeat(100_000);
      const largeSuite = createIsolationSuite({
        target: handlerTarget(() => new Response(bigBody)),
        concurrency: 2,
        rounds: 1,
      });
      const largeReport = await largeSuite.run('/large', {
        users: [{ id: 'u1', canaries: [createCanary('u1')] }],
      });
      expect(largeReport.passed).toBe(true);

      // Handler throwing an error containing a secret canary
      const secret = createCanary('secret-in-err');
      const throwingSuite = createIsolationSuite({
        target: handlerTarget(() => {
          throw new Error(`DB failed for ${secret}`);
        }),
        concurrency: 1,
        rounds: 1,
      });
      const errReport = await throwingSuite.run('/throw', {
        users: [{ id: 'u1', canaries: [secret] }],
        cacheCheck: { verifyAnonymousFollowUp: true },
      });
      expect(errReport.passed).toBe(false);
      expect(errReport.findings[0]?.code).toBe('HTTP_REQUEST_ERROR');
      expect(JSON.stringify(errReport)).not.toContain(secret);

      // Invalid handler return value (null)
      const invalidSuite = createIsolationSuite({
        target: handlerTarget(() => null as unknown as Response),
        concurrency: 1,
        rounds: 1,
      });
      const invalidReport = await invalidSuite.run('/invalid', {
        users: [{ id: 'u1', canaries: [createCanary('u1')] }],
      });
      expect(invalidReport.passed).toBe(false);
      expect(invalidReport.findings[0]?.code).toBe('HTTP_REQUEST_ERROR');
    });

    it('catches plugin exceptions and invalid plugin return values without crashing or leaking secrets', async () => {
      const secret = createCanary('plugin-secret');
      const badPlugins: IsolationPlugin[] = [
        {
          name: 'throwing-inspect',
          inspectResponse: () => {
            throw new Error(`Crash on ${secret}`);
          },
        },
        {
          name: 'non-array-inspect',
          inspectResponse: () => 'bad' as unknown as [],
        },
        {
          name: 'throwing-transform',
          transformBodyForHtmlCheck: () => {
            throw new Error(`Transform crash ${secret}`);
          },
          inspectResponse: () => [],
        },
      ];

      const suite = createIsolationSuite({
        target: handlerTarget(() => new Response('<html>ok</html>')),
        concurrency: 1,
        rounds: 1,
        plugins: badPlugins,
      });

      const report = await suite.run('/plugins', {
        users: [{ id: 'u1', canaries: [secret] }],
      });

      expect(report.passed).toBe(false);
      const pluginErrors = report.findings.filter(
        (f) => f.code === 'PLUGIN_ERROR',
      );
      expect(pluginErrors.length).toBe(3);
      expect(JSON.stringify(report)).not.toContain(secret);
    });

    it('handles HTTP timeouts against a slow local HTTP server', async () => {
      const srv = createServer((_req, _res) => {
        // Intentionally never respond so AbortSignal.timeout fires
      });
      await new Promise<void>((r) => srv.listen(0, '127.0.0.1', () => r()));
      const port = (srv.address() as AddressInfo).port;

      try {
        const suite = createIsolationSuite({
          target: httpTarget(`http://127.0.0.1:${port}`, { timeoutMs: 120 }),
          concurrency: 2,
          rounds: 1,
        });
        const report = await suite.run('/hang', {
          users: [
            { id: 'u1', canaries: [createCanary('u1')] },
            { id: 'u2', canaries: [createCanary('u2')] },
          ],
        });
        expect(report.passed).toBe(false);
        expect(report.findings.every((f) => f.code === 'HTTP_REQUEST_ERROR')).toBe(
          true,
        );
      } finally {
        srv.closeAllConnections();
        await new Promise<void>((r) => srv.close(() => r()));
      }
    });

    it('supports configurable redirect handling (manual and error) on httpTarget', async () => {
      const srv = createServer((_req, res) => {
        res.writeHead(302, { Location: 'https://attacker.example/login' });
        res.end();
      });
      await new Promise<void>((r) => srv.listen(0, '127.0.0.1', () => r()));
      const port = (srv.address() as AddressInfo).port;

      try {
        const manualSuite = createIsolationSuite({
          target: httpTarget(`http://127.0.0.1:${port}`, {
            redirect: 'manual',
          }),
          concurrency: 1,
          rounds: 1,
        });
        const manualReport = await manualSuite.run('/profile', {
          users: [{ id: 'u1', canaries: [createCanary('u1')] }],
          expectedStatus: 302,
        });
        expect(manualReport.passed).toBe(true);

        const errorSuite = createIsolationSuite({
          target: httpTarget(`http://127.0.0.1:${port}`, { redirect: 'error' }),
          concurrency: 1,
          rounds: 1,
        });
        const errorReport = await errorSuite.run('/profile', {
          users: [{ id: 'u1', canaries: [createCanary('u1')] }],
        });
        expect(errorReport.passed).toBe(false);
        expect(errorReport.findings[0]?.code).toBe('HTTP_REQUEST_ERROR');
      } finally {
        srv.closeAllConnections();
        await new Promise<void>((r) => srv.close(() => r()));
      }
    });
  });

  describe('Concurrency & stress tests (10, 25, 50 synthetic users)', () => {
    it.each([10, 25, 50])(
      'maintains strict isolation across %i concurrent synthetic users',
      async (userCount) => {
        const users = Array.from({ length: userCount }, (_, idx) => ({
          id: `user-${idx}`,
          headers: { Authorization: `Bearer tok-${idx}` },
          canaries: [createCanary(`u-${idx}`)],
        }));

        const suite = createIsolationSuite({
          target: handlerTarget((req) => {
            const auth = req.headers.get('authorization') ?? '';
            const match = /Bearer tok-(\d+)/.exec(auth);
            const idx = match ? Number(match[1]) : -1;
            const marker = idx >= 0 ? users[idx]!.canaries[0]! : 'guest';
            return new Response(`<html><body>${marker}</body></html>`, {
              headers: {
                'cache-control': 'private, no-store',
                vary: 'Authorization',
              },
            });
          }),
          concurrency: userCount,
          rounds: 2,
        });

        const report = await suite.run('/stress', {
          users,
          cacheCheck: { expectPrivate: true, expectedVary: ['Authorization'] },
        });

        expect(report.passed).toBe(true);
        expect(report.totalRequests).toBe(userCount * 2);
        expect(report.findings).toHaveLength(0);
      },
    );
  });
});
