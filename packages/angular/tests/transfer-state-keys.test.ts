import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import {
  createCanary,
  createIsolationSuite,
  formatIsolationReport,
  handlerTarget,
  httpTarget,
} from '@vandanasrenuse/angular-ssr-isolation-core';
import { angularTransferState } from '../src/index.js';

describe('Angular TransferState expectedKeys & userScopedKeys validation', () => {
  it('passes when all expectedKeys exist (including falsy values like null, 0, false, "")', async () => {
    const canaryA = createCanary('a');
    const canaryB = createCanary('b');

    const suite = createIsolationSuite({
      target: handlerTarget((req) => {
        const isA = req.headers.get('authorization')?.includes('tok-a');
        const ts = {
          '/api/profile': { marker: isA ? canaryA : canaryB },
          emptyString: '',
          zeroCount: 0,
          flag: false,
          nullable: null,
        };
        return new Response(
          `<html><body>ok<script id="ng-state">${JSON.stringify(ts)}</script></body></html>`,
        );
      }),
      concurrency: 2,
      rounds: 1,
      plugins: [
        angularTransferState({
          expectedKeys: [
            '/api/profile',
            'emptyString',
            'zeroCount',
            'flag',
            'nullable',
          ],
          userScopedKeys: ['/api/profile'],
        }),
      ],
    });

    const report = await suite.run('/profile', {
      users: [
        { id: 'user-a', headers: { Authorization: 'Bearer tok-a' }, canaries: [canaryA] },
        { id: 'user-b', headers: { Authorization: 'Bearer tok-b' }, canaries: [canaryB] },
      ],
    });

    expect(report.passed).toBe(true);
    expect(report.findings).toHaveLength(0);
    expect(formatIsolationReport(report)).toContain('SSR Isolation Report: PASS');
  });

  it('emits TRANSFER_STATE_KEY_MISSING for missing expectedKeys and deduplicates repeated key config', async () => {
    const canaryA = createCanary('a');
    const canaryB = createCanary('b');

    const suite = createIsolationSuite({
      target: handlerTarget((req) => {
        const isA = req.headers.get('authorization')?.includes('tok-a');
        const ts = isA
          ? { presentKey: canaryA, extraKey: 'ok' }
          : { presentKey: canaryB };
        return new Response(
          `<html><body>ok<script id="ng-state">${JSON.stringify(ts)}</script></body></html>`,
        );
      }),
      concurrency: 2,
      rounds: 1,
      plugins: [
        angularTransferState({
          expectedKeys: ['presentKey', 'missingKeyA', 'missingKeyB', 'missingKeyA'],
        }),
      ],
    });

    const report = await suite.run('/keys', {
      users: [
        { id: 'user-a', headers: { Authorization: 'Bearer tok-a' }, canaries: [canaryA] },
        { id: 'user-b', headers: { Authorization: 'Bearer tok-b' }, canaries: [canaryB] },
      ],
    });

    expect(report.passed).toBe(false);
    const missingFindings = report.findings.filter(
      (f) => f.code === 'TRANSFER_STATE_KEY_MISSING',
    );
    // 2 missing unique keys x 2 users = 4 findings
    expect(missingFindings).toHaveLength(4);
    expect(missingFindings.map((f) => f.details?.['key'])).toEqual([
      'missingKeyA',
      'missingKeyB',
      'missingKeyA',
      'missingKeyB',
    ]);

    const formatted = formatIsolationReport(report);
    expect(formatted).toContain('TRANSFER_STATE_KEY_MISSING');
    expect(formatted).toContain('Missing Expected TransferState Key');
    expect(formatted).toContain('key=missingKeyA');
  });

  it('does not treat Object.prototype properties (toString, constructor) as present TransferState keys', async () => {
    const canaryA = createCanary('a');
    const canaryB = createCanary('b');

    const suite = createIsolationSuite({
      target: handlerTarget(
        () =>
          new Response(
            `<html><body>ok<script id="ng-state">{"realKey":"v"}</script></body></html>`,
          ),
      ),
      concurrency: 2,
      rounds: 1,
      plugins: [
        angularTransferState({
          expectedKeys: ['toString', 'constructor', 'realKey'],
        }),
      ],
    });

    const report = await suite.run('/proto', {
      users: [
        { id: 'user-a', canaries: [canaryA] },
        { id: 'user-b', canaries: [canaryB] },
      ],
    });

    expect(report.passed).toBe(false);
    const missingKeys = report.findings
      .filter((f) => f.code === 'TRANSFER_STATE_KEY_MISSING')
      .map((f) => f.details?.['key']);
    expect(missingKeys).toContain('toString');
    expect(missingKeys).toContain('constructor');
    expect(missingKeys).not.toContain('realKey');
  });

  it('distinguishes missing TransferState (TRANSFER_STATE_MISSING) from malformed TransferState (TRANSFER_STATE_MALFORMED)', async () => {
    const canaryA = createCanary('a');
    const canaryB = createCanary('b');

    const missingSuite = createIsolationSuite({
      target: handlerTarget(() => new Response('<html><body>no script</body></html>')),
      concurrency: 2,
      rounds: 1,
      plugins: [angularTransferState({ expectedKeys: ['profile'] })],
    });

    const missingReport = await missingSuite.run('/missing-ts', {
      users: [
        { id: 'user-a', canaries: [canaryA] },
        { id: 'user-b', canaries: [canaryB] },
      ],
    });

    expect(missingReport.passed).toBe(false);
    expect(missingReport.findings.every((f) => f.code === 'TRANSFER_STATE_MISSING')).toBe(true);
    expect(
      missingReport.findings.some((f) => f.code === 'TRANSFER_STATE_KEY_MISSING'),
    ).toBe(false);

    const formattedMissing = formatIsolationReport(missingReport);
    expect(formattedMissing).toContain('TRANSFER_STATE_MISSING');
    expect(formattedMissing).toContain('Missing Angular TransferState Payload');

    const malformedSuite = createIsolationSuite({
      target: handlerTarget(
        () => new Response('<html><body><script id="ng-state">{bad</script></body></html>'),
      ),
      concurrency: 2,
      rounds: 1,
      plugins: [angularTransferState({ expectedKeys: ['profile'] })],
    });

    const malformedReport = await malformedSuite.run('/malformed-ts', {
      users: [
        { id: 'user-a', canaries: [canaryA] },
        { id: 'user-b', canaries: [canaryB] },
      ],
    });

    expect(malformedReport.findings).toHaveLength(2);
    expect(
      malformedReport.findings.every((f) => f.code === 'TRANSFER_STATE_MALFORMED'),
    ).toBe(true);
    expect(
      malformedReport.findings.some((f) => f.code === 'TRANSFER_STATE_KEY_MISSING'),
    ).toBe(false);
    expect(
      malformedReport.findings.some((f) => f.code === 'TRANSFER_STATE_MISSING'),
    ).toBe(false);
  });

  it('does not add requirements when expectedKeys or userScopedKeys are omitted or empty', async () => {
    const canaryA = createCanary('a');
    const canaryB = createCanary('b');

    const suite = createIsolationSuite({
      target: handlerTarget(() => new Response('<html><body>plain</body></html>')),
      concurrency: 2,
      rounds: 1,
      plugins: [angularTransferState({ expectedKeys: [], userScopedKeys: [] })],
    });

    const report = await suite.run('/empty-config', {
      users: [
        { id: 'user-a', canaries: [canaryA] },
        { id: 'user-b', canaries: [canaryB] },
      ],
    });

    expect(report.passed).toBe(true);
    expect(report.findings).toHaveLength(0);
  });

  it('detects cross-user canary leaks in userScopedKeys without double-counting, even when checkCanaries is false', async () => {
    const canaryA = createCanary('a-secret');
    const canaryB = createCanary('b-secret');
    const canaryC = createCanary('c-secret');

    const makeHandler = () =>
      handlerTarget((req) => {
        const auth = req.headers.get('authorization') ?? '';
        const ts = auth.includes('tok-b')
          ? { 'µhttp-client|GET|/api/me': { token: canaryA } }
          : auth.includes('tok-c')
            ? { 'µhttp-client|GET|/api/me': { token: canaryC } }
            : { 'µhttp-client|GET|/api/me': { token: canaryA } };
        return new Response(
          `<html><body>ok<script id="ng-state">${JSON.stringify(ts)}</script></body></html>`,
        );
      });

    const users = [
      { id: 'user-a', headers: { Authorization: 'Bearer tok-a', Cookie: 'sid=secret-a' }, canaries: [canaryA] },
      { id: 'user-b', headers: { Authorization: 'Bearer tok-b', Cookie: 'sid=secret-b' }, canaries: [canaryB] },
      { id: 'user-c', headers: { Authorization: 'Bearer tok-c', Cookie: 'sid=secret-c' }, canaries: [canaryC] },
    ];

    // With default checkCanaries: true -> should NOT double-report
    const defaultSuite = createIsolationSuite({
      target: makeHandler(),
      concurrency: 3,
      rounds: 1,
      plugins: [angularTransferState({ userScopedKeys: ['µhttp-client|GET|/api/me'] })],
    });
    const defaultReport = await defaultSuite.run('/me', { users });

    expect(defaultReport.passed).toBe(false);
    const leaks = defaultReport.findings.filter(
      (f) => f.code === 'TRANSFER_STATE_CANARY_LEAK',
    );
    expect(leaks).toHaveLength(1);
    expect(leaks[0]?.observedInUser).toBe('user-b');
    expect(leaks[0]?.violatedUserBoundary).toBe('user-a');
    expect(leaks[0]?.details?.['key']).toBe('µhttp-client|GET|/api/me');

    // Verify strict redaction in findings & formatted output
    const serialized = JSON.stringify(defaultReport);
    expect(serialized).not.toContain(canaryA);
    expect(serialized).not.toContain('secret-a');
    expect(serialized).not.toContain('tok-a');
    const formatted = formatIsolationReport(defaultReport);
    expect(formatted).not.toContain(canaryA);
    expect(formatted).toContain('key=µhttp-client|GET|/api/me');

    // With checkCanaries: false -> userScopedKeys still inspects configured keys
    const scopedOnlySuite = createIsolationSuite({
      target: makeHandler(),
      concurrency: 3,
      rounds: 1,
      plugins: [
        angularTransferState({
          checkCanaries: false,
          userScopedKeys: ['µhttp-client|GET|/api/me'],
        }),
      ],
    });
    const scopedReport = await scopedOnlySuite.run('/me', { users });
    expect(scopedReport.passed).toBe(false);
    expect(
      scopedReport.findings.filter((f) => f.code === 'TRANSFER_STATE_CANARY_LEAK'),
    ).toHaveLength(1);
  });

  it('does not fail or claim isolation when a userScopedKey has non-canary data or is absent', async () => {
    const canaryA = createCanary('a');
    const canaryB = createCanary('b');

    const suite = createIsolationSuite({
      target: handlerTarget(
        () =>
          new Response(
            `<html><body>ok<script id="ng-state">${JSON.stringify({ prefs: { theme: 'dark' } })}</script></body></html>`,
          ),
      ),
      concurrency: 2,
      rounds: 1,
      plugins: [
        angularTransferState({
          userScopedKeys: ['prefs', 'optionalMissingScopedKey'],
        }),
      ],
    });

    const report = await suite.run('/prefs', {
      users: [
        { id: 'user-a', canaries: [canaryA] },
        { id: 'user-b', canaries: [canaryB] },
      ],
    });

    expect(report.passed).toBe(true);
    expect(report.findings).toHaveLength(0);
  });

  it('validates expectedKeys and userScopedKeys over a real HTTP target', async () => {
    const canaryA = createCanary('http-a');
    const canaryB = createCanary('http-b');

    const server = http.createServer((req, res) => {
      const auth = req.headers.authorization ?? '';
      const ts = auth.includes('http-tok-b')
        ? { profile: { marker: canaryA } } // deliberate leak to user B, missing 'settings'
        : { profile: { marker: canaryA }, settings: { lang: 'en' } };
      res.writeHead(200, {
        'content-type': 'text/html',
        'cache-control': 'private, no-store',
        vary: 'Authorization',
      });
      res.end(`<html><body><script id="ng-state">${JSON.stringify(ts)}</script></body></html>`);
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;

    try {
      const suite = createIsolationSuite({
        target: httpTarget(`http://127.0.0.1:${port}`),
        concurrency: 2,
        rounds: 1,
        plugins: [
          angularTransferState({
            expectedKeys: ['profile', 'settings'],
            userScopedKeys: ['profile'],
          }),
        ],
      });

      const report = await suite.run('/http-profile', {
        users: [
          { id: 'user-a', headers: { Authorization: 'Bearer http-tok-a' }, canaries: [canaryA] },
          { id: 'user-b', headers: { Authorization: 'Bearer http-tok-b' }, canaries: [canaryB] },
        ],
      });

      expect(report.passed).toBe(false);
      expect(
        report.findings.some(
          (f) =>
            f.code === 'TRANSFER_STATE_KEY_MISSING' &&
            f.observedInUser === 'user-b' &&
            f.details?.['key'] === 'settings',
        ),
      ).toBe(true);
      expect(
        report.findings.some(
          (f) =>
            f.code === 'TRANSFER_STATE_CANARY_LEAK' &&
            f.observedInUser === 'user-b' &&
            f.violatedUserBoundary === 'user-a' &&
            f.details?.['key'] === 'profile',
        ),
      ).toBe(true);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
