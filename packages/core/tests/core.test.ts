import { describe, expect, it } from 'vitest';
import {
  collectOtherUserCanaries,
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
import { startMockSsrServer } from '../poc/mock-ssr-server.js';

describe('@vandanasrenuse/angular-ssr-isolation-core', () => {
  it('generates unique high-entropy synthetic canaries', () => {
    const c1 = createCanary('User Email!');
    const c2 = createCanary('User Email!');
    expect(c1).toMatch(/^iso_canary_user-email_[0-9a-f]{24}$/);
    expect(c2).toMatch(/^iso_canary_user-email_[0-9a-f]{24}$/);
    expect(c1).not.toBe(c2);
  });

  it('redacts secrets with SHA-256 fingerprints, headers, text, and route queries', () => {
    const shortPin = '9876';
    const fp = redactSecret(shortPin);
    expect(fp).not.toContain('9876');
    expect(fp).not.toContain('876');
    expect(fp).toMatch(/^\[REDACTED:len=4,sha256=[0-9a-f]{8}\]$/);

    const hdrs = redactHeaders({
      Authorization: 'Bearer secret-token',
      Cookie: 'sid=secret-sid',
      'Set-Cookie': 'sid=secret-sid',
      Accept: 'text/html',
    });
    expect(hdrs['Authorization']).not.toContain('secret-token');
    expect(hdrs['Cookie']).not.toContain('secret-sid');
    expect(hdrs['Set-Cookie']).not.toContain('secret-sid');
    expect(hdrs['Accept']).toBe('text/html');

    const canary = createCanary('alice');
    expect(redactText(`Error for ${canary}`, [canary])).not.toContain(canary);
    expect(sanitizeRouteForReport('/cb?token=secret#hash')).toBe('/cb');
  });

  it('validates Cache-Control and Vary headers', () => {
    const unsafe = new Headers({ 'cache-control': 'public, max-age=60' });
    const unsafeFindings = validateCacheHeaders('/profile', 'user-a', unsafe, {
      expectPrivate: true,
    });
    expect(unsafeFindings).toHaveLength(1);
    expect(unsafeFindings[0]?.code).toBe('CACHE_CONTROL_UNSAFE');

    const missingVary = new Headers({
      'cache-control': 'private, no-store',
      vary: 'Accept-Encoding',
    });
    const varyFindings = validateCacheHeaders('/profile', 'user-a', missingVary, {
      expectedVary: ['Cookie', 'Authorization'],
    });
    expect(varyFindings).toHaveLength(1);
    expect(varyFindings[0]?.code).toBe('VARY_HEADER_MISSING');

    const valid = new Headers({
      'cache-control': 'private, no-store',
      vary: 'cookie, authorization',
    });
    expect(
      validateCacheHeaders('/profile', 'user-a', valid, {
        expectPrivate: true,
        expectedVary: ['Cookie', 'Authorization'],
      }),
    ).toHaveLength(0);
  });

  it('passes isolated concurrent synthetic users over httpTarget', async () => {
    const userACanary = createCanary('alice');
    const userBCanary = createCanary('bob');
    const server = await startMockSsrServer({
      mode: 'isolated',
      userACanary,
      userBCanary,
    });

    try {
      const suite = createIsolationSuite({
        target: httpTarget(server.url, { timeoutMs: 2000 }),
        concurrency: 6,
        rounds: 3,
      });

      const report = await suite.run('/dashboard', {
        users: [
          {
            id: 'user-a',
            headers: { Authorization: 'Bearer synthetic-token-a' },
            canaries: [userACanary],
          },
          {
            id: 'user-b',
            headers: { Authorization: 'Bearer synthetic-token-b' },
            canaries: [userBCanary],
          },
        ],
        cacheCheck: {
          expectPrivate: true,
          expectedVary: ['Cookie', 'Authorization'],
          verifyAnonymousFollowUp: true,
        },
      });

      expect(report.passed).toBe(true);
      expect(report.totalRequests).toBe(7);
      expect(report.findings).toEqual([]);
      expect(report.userResults.map((u) => [u.userId, u.status])).toEqual([
        ['user-a', 'PASS'],
        ['user-b', 'PASS'],
      ]);
    } finally {
      await server.close();
    }
  });

  it('detects cross-user HTML leakage and anonymous follow-up leakage', async () => {
    const userACanary = createCanary('alice');
    const userBCanary = createCanary('bob');
    const server = await startMockSsrServer({
      mode: 'leaking',
      userACanary,
      userBCanary,
      leakToAnonymous: true,
    });

    try {
      const suite = createIsolationSuite({
        target: server.url,
        concurrency: 2,
        rounds: 1,
      });
      const report = await suite.run('/profile?token=sensitive', {
        users: [
          {
            id: 'user-a',
            cookies: { sid: 'synthetic-a' },
            canaries: [userACanary],
          },
          {
            id: 'user-b',
            cookies: { sid: 'synthetic-b' },
            canaries: [userBCanary],
          },
        ],
        cacheCheck: { verifyAnonymousFollowUp: true },
      });

      expect(report.passed).toBe(false);
      expect(report.route).toBe('/profile');
      expect(
        report.findings.some(
          (f) =>
            f.code === 'HTML_CANARY_LEAK' &&
            f.violatedUserBoundary === 'user-a' &&
            f.observedInUser === 'user-b',
        ),
      ).toBe(true);
      expect(
        report.findings.some(
          (f) =>
            f.code === 'ANONYMOUS_SHARED_RESPONSE_LEAK' &&
            f.violatedUserBoundary === 'user-a' &&
            f.observedInUser === 'anonymous',
        ),
      ).toBe(true);
      const serialized = JSON.stringify(report);
      expect(serialized).not.toContain(userACanary);
      expect(serialized).not.toContain('synthetic-a');
    } finally {
      await server.close();
    }
  });

  it('supports in-process Request-to-Response handlerTarget and IsolationPlugin contract', async () => {
    const userACanary = createCanary('alice-handler');
    const userBCanary = createCanary('bob-handler');

    const mockPlugin: IsolationPlugin = {
      name: 'mock-state-plugin',
      transformBodyForHtmlCheck: (body) =>
        body.replace(/<script id="mock-state">[\s\S]*?<\/script>/gi, ''),
      inspectResponse: (ctx) => {
        const match = /<script id="mock-state">([\s\S]*?)<\/script>/i.exec(
          ctx.response.body,
        );
        if (!match) return [];
        const others = collectOtherUserCanaries(ctx.user, ctx.allUsers);
        return others
          .filter((o) => match[1]?.includes(o.canary))
          .map((o) => ({
            code: 'PLUGIN_STATE_LEAK',
            severity: 'error' as const,
            route: ctx.route,
            violatedUserBoundary: o.ownerId,
            observedInUser: ctx.user.id,
            message: 'Leaked in plugin state',
          }));
      },
    };

    const target = handlerTarget((req) => {
      const auth = req.headers.get('authorization') ?? '';
      const isA = auth.includes('token-a');
      const stateCanary = userACanary; // deliberate leak in mock-state
      const htmlCanary = isA ? userACanary : userBCanary;
      return new Response(
        `<html><body>${htmlCanary}<script id="mock-state">${stateCanary}</script></body></html>`,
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
      plugins: [mockPlugin],
    });

    const report = await suite.run('/app', {
      users: [
        {
          id: 'user-a',
          headers: { Authorization: 'Bearer token-a' },
          canaries: [userACanary],
        },
        {
          id: 'user-b',
          headers: { Authorization: 'Bearer token-b' },
          canaries: [userBCanary],
        },
      ],
    });

    expect(report.passed).toBe(false);
    expect(report.findings.some((f) => f.code === 'PLUGIN_STATE_LEAK')).toBe(
      true,
    );
    expect(report.findings.some((f) => f.code === 'HTML_CANARY_LEAK')).toBe(
      false,
    );
  });

  it('handles unreachable HTTP targets and timeouts gracefully', async () => {
    const suite = createIsolationSuite({
      target: httpTarget('http://127.0.0.1:1', { timeoutMs: 300 }),
      concurrency: 1,
      rounds: 1,
    });
    const report = await suite.run('/profile?secret=123', {
      users: [{ id: 'user-a', canaries: [createCanary('a')] }],
    });
    expect(report.passed).toBe(false);
    expect(report.findings[0]?.code).toBe('HTTP_REQUEST_ERROR');
    expect(report.findings[0]?.route).toBe('/profile');
  });
});
