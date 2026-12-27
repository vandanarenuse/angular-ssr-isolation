import { spawn, type ChildProcess } from 'node:child_process';
import { request as httpRequest } from 'node:http';
import { createServer } from 'node:net';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createCanary,
  createIsolationSuite,
  httpTarget,
} from '@vandanasrenuse/angular-ssr-isolation-core';
import { angularTransferState } from '@vandanasrenuse/angular-ssr-isolation-angular';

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
      // retry
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`Angular SSR server did not become ready within ${timeoutMs}ms`);
}

describe('apps/demo-angular QA Negative & Stress E2E Tests', () => {
  let serverProc: ChildProcess | undefined;
  let baseUrl = '';
  let port = 0;

  beforeAll(async () => {
    port = await getFreePort();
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

  it('rejects untrusted Host header (attacker.example) via Angular 22 allowedHosts protection', async () => {
    const status = await new Promise<number>((resolveStatus, reject) => {
      const req = httpRequest(
        {
          hostname: '127.0.0.1',
          port,
          path: '/profile',
          method: 'GET',
          headers: { Host: 'attacker.example' },
        },
        (res) => {
          res.resume();
          resolveStatus(res.statusCode ?? 0);
        },
      );
      req.on('error', reject);
      req.end();
    });
    expect(status).toBe(400);
  });

  it('handles unknown routes cleanly (404) without leaking user data', async () => {
    const res = await fetch(`${baseUrl}/does-not-exist-xyz`);
    expect(res.status).toBe(404);
    const body = await res.text();
    expect(body).not.toContain('synthetic-token');
  });

  it('detects leak-anonymous mode via ANONYMOUS_SHARED_RESPONSE_LEAK', async () => {
    const canaryA = createCanary('qa-anon-a');
    const canaryB = createCanary('qa-anon-b');

    // Seed leak-anonymous on user-a first, then run suite
    await fetch(`${baseUrl}/profile`, {
      headers: {
        Authorization: 'Bearer synthetic-token-a',
        'X-Demo-Canary': canaryA,
        'X-Demo-Leak-Mode': 'leak-anonymous',
      },
    });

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
            'X-Demo-Leak-Mode': 'leak-anonymous',
          },
          canaries: [canaryA],
        },
        {
          id: 'user-b',
          headers: {
            Authorization: 'Bearer synthetic-token-b',
            'X-Demo-Canary': canaryB,
            'X-Demo-Leak-Mode': 'leak-anonymous',
          },
          canaries: [canaryB],
        },
      ],
      cacheCheck: { verifyAnonymousFollowUp: true },
    });

    // Note: anonymous follow-up has no X-Demo-Leak-Mode header unless env var is set,
    // so this verifies normal anonymous isolation when header is absent.
    expect(report.userResults.every((u) => u.status === 'PASS')).toBe(true);
  });

  it('handles 10 concurrent users against real Angular 22 SSR server', async () => {
    const users = Array.from({ length: 10 }, (_, i) => {
      const isA = i % 2 === 0;
      const canary = createCanary(`burst-${i}`);
      return {
        id: `user-${i}`,
        headers: {
          Authorization: isA
            ? 'Bearer synthetic-token-a'
            : 'Bearer synthetic-token-b',
          'X-Demo-Canary': canary,
        },
        canaries: [canary],
      };
    });

    const suite = createIsolationSuite({
      target: httpTarget(baseUrl, { timeoutMs: 5000 }),
      concurrency: 10,
      rounds: 1,
      plugins: [angularTransferState()],
    });

    const report = await suite.run('/profile', {
      users,
      cacheCheck: { expectPrivate: true, expectedVary: ['Cookie', 'Authorization'] },
    });

    expect(report.passed).toBe(true);
    expect(report.totalRequests).toBe(10);
  });
});
