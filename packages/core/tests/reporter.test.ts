import { describe, expect, it } from 'vitest';
import {
  createCanary,
  createIsolationSuite,
  formatIsolationReport,
  handlerTarget,
  type IsolationReport,
} from '../src/index.js';

describe('formatIsolationReport (@vandanasrenuse/angular-ssr-isolation-core)', () => {
  it('formats a passing report with no findings deterministically and without mutating input', () => {
    const report: IsolationReport = {
      passed: true,
      route: '/profile',
      totalRequests: 4,
      userResults: [
        { userId: 'user-a', status: 'PASS', requestsSent: 2, findingsCount: 0 },
        { userId: 'user-b', status: 'PASS', requestsSent: 2, findingsCount: 0 },
      ],
      findings: [],
      disclaimer: 'Scope Notice: Tested route only.',
    };
    const snapshot = structuredClone(report);

    const out1 = formatIsolationReport(report);
    const out2 = formatIsolationReport(report);

    expect(out1).toBe(out2);
    expect(report).toEqual(snapshot);
    expect(out1).toContain('SSR Isolation Report: PASS');
    expect(out1).toContain('Findings (0):');
    expect(out1).toContain('None - no isolation issues detected');
    expect(out1).toContain('Notice: Scope Notice: Tested route only.');
  });

  it('formats every supported finding code and unknown finding codes safely', () => {
    const codes = [
      'HTML_CANARY_LEAK',
      'TRANSFER_STATE_CANARY_LEAK',
      'TRANSFER_STATE_MALFORMED',
      'CACHE_CONTROL_UNSAFE',
      'VARY_HEADER_MISSING',
      'ANONYMOUS_SHARED_RESPONSE_LEAK',
      'UNEXPECTED_HTTP_STATUS',
      'HTTP_REQUEST_ERROR',
      'PLUGIN_ERROR',
      'CUSTOM_UNKNOWN_CODE',
    ] as const;

    const report: IsolationReport = {
      passed: false,
      route: '/dashboard',
      totalRequests: 10,
      userResults: [
        { userId: 'user-b', status: 'FAIL', requestsSent: 5, findingsCount: 10 },
      ],
      findings: codes.map((code, i) => ({
        code,
        severity: code === 'TRANSFER_STATE_MALFORMED' ? 'warning' : 'error',
        route: '/dashboard',
        observedInUser: 'user-b',
        violatedUserBoundary: i === 0 ? 'user-a' : undefined,
        message: `Test finding for ${code}`,
        details: { expectedStatus: [200, 204], actualStatus: 500 },
      })),
      disclaimer: 'Scope Notice',
    };

    const output = formatIsolationReport(report);
    expect(output).toContain('SSR Isolation Report: FAIL');
    expect(output).toContain('Findings (10):');
    for (const code of codes) {
      expect(output).toContain(code);
    }
    expect(output).toContain('Unrecognized Isolation Finding');
    expect(output).toContain('Remediation:');
    expect(output).toContain('expectedStatus=200, 204');
  });

  it('handles missing optional details, empty userResults, Unicode, and multiline values', () => {
    const report: IsolationReport = {
      passed: false,
      route: '/üser?token=secret#frag',
      totalRequests: 1,
      userResults: [],
      findings: [
        {
          code: 'HTML_CANARY_LEAK',
          severity: 'error',
          route: '/üser?token=secret',
          observedInUser: 'user-ü',
          message: 'Line 1\nLine 2\r\nLine 3',
        },
      ],
      disclaimer: '',
    };

    const output = formatIsolationReport(report);
    expect(output).toContain('Route: /üser');
    expect(output).not.toContain('token=secret');
    expect(output).toContain('- (none)');
    expect(output).toContain('Why: Line 1 Line 2 Line 3');
    expect(output).not.toContain('\nLine 2');
  });

  it('redacts sensitive details, inline tokens, cookies, and raw HTML/objects', () => {
    const rawCanary = createCanary('sensitive');
    const report: IsolationReport = {
      passed: false,
      route: '/account',
      totalRequests: 2,
      userResults: [
        { userId: 'user-b', status: 'FAIL', requestsSent: 1, findingsCount: 1 },
      ],
      findings: [
        {
          code: 'CUSTOM_PLUGIN_LEAK',
          severity: 'error',
          route: '/account',
          observedInUser: 'user-b',
          message: `Leaked Bearer super-secret-jwt-token and ${rawCanary} and sid=private-session-99`,
          details: {
            token: 'raw-token-value',
            cookie: 'sid=abc123',
            rawHtml: '<html>secret-body</html>',
            nested: { secret: 'hidden' },
            safeTag: '[REDACTED:len=40,sha256=12345678]',
            nullVal: null,
          },
        },
      ],
      disclaimer: 'Scope Notice',
    };

    const output = formatIsolationReport(report);
    expect(output).not.toContain('super-secret-jwt-token');
    expect(output).not.toContain(rawCanary);
    expect(output).not.toContain('private-session-99');
    expect(output).not.toContain('raw-token-value');
    expect(output).not.toContain('abc123');
    expect(output).not.toContain('secret-body');
    expect(output).not.toContain('hidden');
    expect(output).toContain('[REDACTED:len=40,sha256=12345678]');
    expect(output).toContain('[REDACTED:object]');
    expect(output).toContain('nullVal=none');
  });

  it('does not alter evaluation results and allows legitimate 401 on anonymous follow-up', async () => {
    const canaryA = createCanary('a');
    const canaryB = createCanary('b');

    const suite = createIsolationSuite({
      target: handlerTarget((req) => {
        const auth = req.headers.get('authorization') ?? '';
        if (!auth) {
          return new Response('Unauthorized', { status: 401 });
        }
        const marker = auth.includes('token-a') ? canaryA : canaryB;
        return new Response(`<html><body>${marker}</body></html>`, {
          headers: {
            'cache-control': 'private, no-store',
            vary: 'Cookie, Authorization',
          },
        });
      }),
      concurrency: 2,
      rounds: 1,
    });

    const report = await suite.run('/profile', {
      users: [
        {
          id: 'user-a',
          headers: { Authorization: 'Bearer token-a' },
          canaries: [canaryA],
        },
        {
          id: 'user-b',
          headers: { Authorization: 'Bearer token-b' },
          canaries: [canaryB],
        },
      ],
      cacheCheck: {
        expectPrivate: true,
        expectedVary: ['Cookie', 'Authorization'],
        verifyAnonymousFollowUp: true,
      },
    });

    const formatted = formatIsolationReport(report);
    expect(report.passed).toBe(true);
    expect(report.findings).toEqual([]);
    expect(formatted).toContain('SSR Isolation Report: PASS');
    expect(formatted).toContain('Total Requests: 3');
  });

  it('formats TRANSFER_STATE_MISSING and TRANSFER_STATE_KEY_MISSING with remediation guidance', () => {
    const output = formatIsolationReport({
      passed: false,
      route: '/dashboard',
      totalRequests: 2,
      userResults: [
        { userId: 'user-a', status: 'FAIL', requestsSent: 1, findingsCount: 1 },
        { userId: 'user-b', status: 'FAIL', requestsSent: 1, findingsCount: 1 },
      ],
      findings: [
        {
          code: 'TRANSFER_STATE_MISSING',
          severity: 'error',
          route: '/dashboard',
          observedInUser: 'user-a',
          message: 'Missing <script id="ng-state">.',
          details: { scriptId: 'ng-state', expectedKeys: ['profile'] },
        },
        {
          code: 'TRANSFER_STATE_KEY_MISSING',
          severity: 'error',
          route: '/dashboard',
          observedInUser: 'user-b',
          message: 'Missing expected TransferState key "profile".',
          details: { scriptId: 'ng-state', key: 'profile' },
        },
      ],
      disclaimer: 'Synthetic SSR isolation test only.',
    });

    expect(output).toContain('TRANSFER_STATE_MISSING - Missing Angular TransferState Payload');
    expect(output).toContain('TRANSFER_STATE_KEY_MISSING - Missing Expected TransferState Key');
    expect(output).toContain('expectedKeys=profile');
    expect(output).toContain('key=profile');
  });
});
