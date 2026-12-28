import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createCanary,
  createIsolationSuite,
  formatIsolationReport,
  httpTarget,
} from '@vandanasrenuse/angular-ssr-isolation-core';
import {
  angularTransferState,
  extractTransferState,
} from '@vandanasrenuse/angular-ssr-isolation-angular';

const __dirname = dirname(fileURLToPath(import.meta.url));
const serverEntry = resolve(__dirname, '../dist/demo-angular/server/server.mjs');

async function getFreePort(): Promise<number> {
  return new Promise((resolvePort, reject) => {
    const srv = createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      if (!addr || typeof addr === 'string') {
        srv.close(() => reject(new Error('Failed to allocate free port')));
        return;
      }
      const port = addr.port;
      srv.close((err) => (err ? reject(err) : resolvePort(port)));
    });
  });
}

async function waitForServerReady(url: string, timeoutMs = 15000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${url}/profile`, {
        signal: AbortSignal.timeout(1000),
      });
      if (res.ok) return;
    } catch {
      // Server not listening yet; retry immediately on next tick
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`Angular SSR server did not become ready within ${timeoutMs}ms`);
}

describe('apps/demo-angular E2E SSR Isolation (Real Angular 22 SSR Server)', () => {
  let serverProc: ChildProcess | undefined;
  let baseUrl = '';

  beforeAll(async () => {
    const port = await getFreePort();
    baseUrl = `http://localhost:${port}`;
    serverProc = spawn(process.execPath, [serverEntry], {
      env: { ...process.env, PORT: String(port) },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    await waitForServerReady(baseUrl);
  }, 20000);

  afterAll(async () => {
    if (serverProc && !serverProc.killed) {
      serverProc.kill();
    }
  });

  it('1-4 & 7. Isolated mode: User A & User B pass with no HTML/TransferState leaks and clean anonymous follow-up', async () => {
    const canaryA = createCanary('demo-alice');
    const canaryB = createCanary('demo-bob');

    const suite = createIsolationSuite({
      target: httpTarget(baseUrl, { timeoutMs: 5000 }),
      concurrency: 4,
      rounds: 2,
      plugins: [angularTransferState()],
    });

    const report = await suite.run('/profile', {
      users: [
        {
          id: 'user-a',
          headers: {
            Authorization: 'Bearer synthetic-token-a',
            'X-Demo-Canary': canaryA,
          },
          canaries: [canaryA],
        },
        {
          id: 'user-b',
          headers: {
            Authorization: 'Bearer synthetic-token-b',
            'X-Demo-Canary': canaryB,
          },
          canaries: [canaryB],
        },
      ],
      cacheCheck: {
        expectPrivate: true,
        expectedVary: ['Cookie', 'Authorization'],
        verifyAnonymousFollowUp: true,
      },
    });

    expect(report.passed).toBe(true);
    expect(report.findings).toEqual([]);
    expect(report.userResults.map((u) => [u.userId, u.status])).toEqual([
      ['user-a', 'PASS'],
      ['user-b', 'PASS'],
    ]);

    // Verify Angular actually rendered <script id="ng-state"> with user-a's canary
    const resA = await fetch(`${baseUrl}/profile`, {
      headers: {
        Authorization: 'Bearer synthetic-token-a',
        'X-Demo-Canary': canaryA,
      },
    });
    const htmlA = await resA.text();
    const tsA = extractTransferState(htmlA);
    expect(tsA.status).toBe('ok');
    expect(JSON.stringify(tsA.data)).toContain(canaryA);
    expect(JSON.stringify(tsA.data)).not.toContain(canaryB);
  });

  it('5. Deliberate leak-both mode detects both HTML_CANARY_LEAK and TRANSFER_STATE_CANARY_LEAK', async () => {
    const canaryA = createCanary('leak-both-a');
    const canaryB = createCanary('leak-both-b');

    const suite = createIsolationSuite({
      target: httpTarget(baseUrl),
      concurrency: 2,
      rounds: 2,
      plugins: [angularTransferState()],
    });

    const report = await suite.run('/profile', {
      users: [
        {
          id: 'user-a',
          headers: {
            Authorization: 'Bearer synthetic-token-a',
            'X-Demo-Canary': canaryA,
            'X-Demo-Leak-Mode': 'leak-both',
          },
          canaries: [canaryA],
        },
        {
          id: 'user-b',
          headers: {
            Authorization: 'Bearer synthetic-token-b',
            'X-Demo-Canary': canaryB,
            'X-Demo-Leak-Mode': 'leak-both',
          },
          canaries: [canaryB],
        },
      ],
    });

    expect(report.passed).toBe(false);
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
          f.code === 'TRANSFER_STATE_CANARY_LEAK' &&
          f.violatedUserBoundary === 'user-a' &&
          f.observedInUser === 'user-b',
      ),
    ).toBe(true);
    expect(JSON.stringify(report)).not.toContain(canaryA);
  });

  it('6. Deliberate TransferState-only leak does NOT produce duplicate HTML_CANARY_LEAK finding', async () => {
    const canaryA = createCanary('ts-only-a');
    const canaryB = createCanary('ts-only-b');

    const suite = createIsolationSuite({
      target: httpTarget(baseUrl),
      concurrency: 2,
      rounds: 2,
      plugins: [angularTransferState()],
    });

    const report = await suite.run('/profile', {
      users: [
        {
          id: 'user-a',
          headers: {
            Authorization: 'Bearer synthetic-token-a',
            'X-Demo-Canary': canaryA,
            'X-Demo-Leak-Mode': 'leak-transfer-state-only',
          },
          canaries: [canaryA],
        },
        {
          id: 'user-b',
          headers: {
            Authorization: 'Bearer synthetic-token-b',
            'X-Demo-Canary': canaryB,
            'X-Demo-Leak-Mode': 'leak-transfer-state-only',
          },
          canaries: [canaryB],
        },
      ],
    });

    expect(report.passed).toBe(false);
    expect(
      report.findings.some((f) => f.code === 'TRANSFER_STATE_CANARY_LEAK'),
    ).toBe(true);
    expect(
      report.findings.some((f) => f.code === 'HTML_CANARY_LEAK'),
    ).toBe(false);
  });

  it('8. Detects unsafe Cache-Control and missing Vary headers', async () => {
    const canaryA = createCanary('cache-a');
    const canaryB = createCanary('cache-b');

    const suite = createIsolationSuite({
      target: httpTarget(baseUrl),
      concurrency: 2,
      rounds: 1,
      plugins: [angularTransferState()],
    });

    const report = await suite.run('/profile', {
      users: [
        {
          id: 'user-a',
          headers: {
            Authorization: 'Bearer synthetic-token-a',
            'X-Demo-Canary': canaryA,
            'X-Demo-Cache-Mode': 'unsafe-public',
          },
          canaries: [canaryA],
        },
        {
          id: 'user-b',
          headers: {
            Authorization: 'Bearer synthetic-token-b',
            'X-Demo-Canary': canaryB,
            'X-Demo-Cache-Mode': 'unsafe-public',
          },
          canaries: [canaryB],
        },
      ],
      cacheCheck: {
        expectPrivate: true,
        expectedVary: ['Cookie', 'Authorization'],
      },
    });

    expect(report.passed).toBe(false);
    expect(
      report.findings.some((f) => f.code === 'CACHE_CONTROL_UNSAFE'),
    ).toBe(true);
    expect(
      report.findings.some((f) => f.code === 'VARY_HEADER_MISSING'),
    ).toBe(true);
  });

  it('9. Handles unreachable server and timeouts safely', async () => {
    const suite = createIsolationSuite({
      target: httpTarget('http://127.0.0.1:1', { timeoutMs: 300 }),
      concurrency: 1,
      rounds: 1,
      plugins: [angularTransferState()],
    });

    const report = await suite.run('/profile?token=do-not-expose', {
      users: [{ id: 'user-a', canaries: [createCanary('timeout-a')] }],
    });

    expect(report.passed).toBe(false);
    expect(report.findings[0]?.code).toBe('HTTP_REQUEST_ERROR');
    expect(report.findings[0]?.route).toBe('/profile');
  });

  it('10. Validates expectedKeys, userScopedKeys, expectedStatus, and formatIsolationReport() in isolated mode', async () => {
    const canaryA = createCanary('v020-pass-a');
    const canaryB = createCanary('v020-pass-b');

    const suite = createIsolationSuite({
      target: httpTarget(baseUrl, { timeoutMs: 5000 }),
      concurrency: 2,
      rounds: 1,
      plugins: [
        angularTransferState({
          expectedKeys: ['demoProfileState'],
          userScopedKeys: ['demoProfileState'],
        }),
      ],
    });

    const report = await suite.run('/profile', {
      expectedStatus: 200,
      users: [
        {
          id: 'user-a',
          headers: { Authorization: 'Bearer synthetic-token-a', 'X-Demo-Canary': canaryA },
          canaries: [canaryA],
        },
        {
          id: 'user-b',
          headers: { Authorization: 'Bearer synthetic-token-b', 'X-Demo-Canary': canaryB },
          canaries: [canaryB],
        },
      ],
    });

    expect(report.passed).toBe(true);
    expect(report.findings).toEqual([]);
    const formatted = formatIsolationReport(report);
    expect(formatted).toContain('SSR Isolation Report: PASS');
    expect(formatted).toContain('Route: /profile');
  });

  it('11. Detects missing expected TransferState key and formats explainable report', async () => {
    const canaryA = createCanary('v020-miss-a');
    const canaryB = createCanary('v020-miss-b');

    const suite = createIsolationSuite({
      target: httpTarget(baseUrl, { timeoutMs: 5000 }),
      concurrency: 2,
      rounds: 1,
      plugins: [
        angularTransferState({
          expectedKeys: ['demoProfileState', 'missingDemoKey'],
        }),
      ],
    });

    const report = await suite.run('/profile', {
      expectedStatus: 200,
      users: [
        {
          id: 'user-a',
          headers: { Authorization: 'Bearer synthetic-token-a', 'X-Demo-Canary': canaryA },
          canaries: [canaryA],
        },
        {
          id: 'user-b',
          headers: { Authorization: 'Bearer synthetic-token-b', 'X-Demo-Canary': canaryB },
          canaries: [canaryB],
        },
      ],
    });

    expect(report.passed).toBe(false);
    expect(
      report.findings.some(
        (f) =>
          f.code === 'TRANSFER_STATE_KEY_MISSING' &&
          f.details?.['key'] === 'missingDemoKey',
      ),
    ).toBe(true);

    const formatted = formatIsolationReport(report);
    expect(formatted).toContain('SSR Isolation Report: FAIL');
    expect(formatted).toContain('TRANSFER_STATE_KEY_MISSING - Missing Expected TransferState Key');
    expect(formatted).toContain('key=missingDemoKey');
  });

  it('12. Detects canary leak inside userScopedKeys without exposing raw canary in formatted report', async () => {
    const canaryA = createCanary('v020-scoped-a');
    const canaryB = createCanary('v020-scoped-b');

    const suite = createIsolationSuite({
      target: httpTarget(baseUrl, { timeoutMs: 5000 }),
      concurrency: 2,
      rounds: 1,
      plugins: [
        angularTransferState({
          userScopedKeys: ['demoProfileState'],
        }),
      ],
    });

    const report = await suite.run('/profile', {
      expectedStatus: 200,
      users: [
        {
          id: 'user-a',
          headers: {
            Authorization: 'Bearer synthetic-token-a',
            'X-Demo-Canary': canaryA,
            'X-Demo-Leak-Mode': 'leak-transfer-state-only',
          },
          canaries: [canaryA],
        },
        {
          id: 'user-b',
          headers: {
            Authorization: 'Bearer synthetic-token-b',
            'X-Demo-Canary': canaryB,
            'X-Demo-Leak-Mode': 'leak-transfer-state-only',
          },
          canaries: [canaryB],
        },
      ],
    });

    expect(report.passed).toBe(false);
    expect(
      report.findings.some(
        (f) =>
          f.code === 'TRANSFER_STATE_CANARY_LEAK' &&
          f.violatedUserBoundary === 'user-a' &&
          f.observedInUser === 'user-b' &&
          f.details?.['key'] === 'demoProfileState',
      ),
    ).toBe(true);

    const formatted = formatIsolationReport(report);
    expect(formatted).toContain('TRANSFER_STATE_CANARY_LEAK - Cross-User TransferState Canary Leakage');
    expect(formatted).toContain('key=demoProfileState');
    expect(formatted).not.toContain(canaryA);
  });

  it('13. Detects unexpected HTTP status against expectedStatus and formats explainable report', async () => {
    const canaryA = createCanary('v020-status-a');
    const canaryB = createCanary('v020-status-b');

    const suite = createIsolationSuite({
      target: httpTarget(baseUrl, { timeoutMs: 5000 }),
      concurrency: 2,
      rounds: 1,
      plugins: [angularTransferState()],
    });

    // /profile returns HTTP 200; expecting 201 deterministically triggers UNEXPECTED_HTTP_STATUS
    const report = await suite.run('/profile', {
      expectedStatus: 201,
      users: [
        {
          id: 'user-a',
          headers: { Authorization: 'Bearer synthetic-token-a', 'X-Demo-Canary': canaryA },
          canaries: [canaryA],
        },
        {
          id: 'user-b',
          headers: { Authorization: 'Bearer synthetic-token-b', 'X-Demo-Canary': canaryB },
          canaries: [canaryB],
        },
      ],
    });

    expect(report.passed).toBe(false);
    expect(
      report.findings.some(
        (f) =>
          f.code === 'UNEXPECTED_HTTP_STATUS' &&
          f.details?.['actualStatus'] === 200,
      ),
    ).toBe(true);

    const formatted = formatIsolationReport(report);
    expect(formatted).toContain('UNEXPECTED_HTTP_STATUS - Unexpected HTTP Response Status');
    expect(formatted).toContain('actualStatus=200');
  });
});
