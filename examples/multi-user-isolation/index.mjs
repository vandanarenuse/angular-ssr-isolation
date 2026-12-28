import { createServer } from 'node:http';
import {
  createCanary,
  createIsolationSuite,
  formatIsolationReport,
  httpTarget,
} from '@vandanasrenuse/angular-ssr-isolation-core';
import { angularTransferState } from '@vandanasrenuse/angular-ssr-isolation-angular';

/**
 * Starts a local HTTP server emitting Angular-style <script id="ng-state"> TransferState.
 * Note: `mode: 'leak'` is strictly for local testing—never use in production.
 */
async function startMultiUserServer({ mode, canaryA, canaryB }) {
  const server = createServer((req, res) => {
    const cookie = req.headers.cookie ?? '';
    const isUserA = cookie.includes('sid=synthetic-a');
    const isUserB = cookie.includes('sid=synthetic-b');

    let userId = 'anonymous';
    let htmlMarker = 'public-guest-view';
    let tsMarker = 'public-guest-view';

    if (isUserA) {
      userId = 'user-a';
      htmlMarker = canaryA;
      tsMarker = canaryA;
    } else if (isUserB) {
      userId = 'user-b';
      htmlMarker = canaryB;
      // Intentional test-only leak: TransferState leaks User A's canary to User B
      tsMarker = mode === 'leak' ? canaryA : canaryB;
    } else if (mode === 'leak') {
      // Intentional test-only leak: anonymous follow-up receives User A's canary
      htmlMarker = canaryA;
      tsMarker = canaryA;
    }

    const ngState = JSON.stringify({
      'ɵhttp-client|GET|/api/me': { userId, marker: tsMarker },
    });

    if (mode === 'leak') {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, max-age=60',
      });
    } else {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'private, no-store',
        Vary: 'Cookie, Authorization',
      });
    }

    res.end(
      `<!doctype html><html><body><main data-user="${userId}"><p>${htmlMarker}</p></main><script id="ng-state" type="application/json">${ngState}</script></body></html>`,
    );
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  return {
    url: `http://127.0.0.1:${addr.port}`,
    close: () => new Promise((resolve, reject) => server.close((e) => (e ? reject(e) : resolve()))),
  };
}

async function main() {
  const canaryA = createCanary('alice');
  const canaryB = createCanary('bob');

  const scenario = {
    expectedStatus: 200,
    users: [
      { id: 'user-a', cookies: { sid: 'synthetic-a' }, canaries: [canaryA] },
      { id: 'user-b', cookies: { sid: 'synthetic-b' }, canaries: [canaryB] },
    ],
    cacheCheck: {
      expectPrivate: true,
      expectedVary: ['Cookie', 'Authorization'],
      verifyAnonymousFollowUp: true,
    },
  };

  const transferStatePlugin = angularTransferState({
    expectedKeys: ['ɵhttp-client|GET|/api/me'],
    userScopedKeys: ['ɵhttp-client|GET|/api/me'],
  });

  // 1. Isolated mode
  const isolated = await startMultiUserServer({ mode: 'isolated', canaryA, canaryB });
  try {
    const suite = createIsolationSuite({
      target: httpTarget(isolated.url),
      concurrency: 4,
      rounds: 2,
      plugins: [transferStatePlugin],
    });
    const passReport = await suite.run('/dashboard', scenario);
    console.log('=== MULTI-USER: ISOLATED (PASS) ===');
    console.log(formatIsolationReport(passReport));
  } finally {
    await isolated.close();
  }

  // 2. Deliberate test-only leak mode
  const leaking = await startMultiUserServer({ mode: 'leak', canaryA, canaryB });
  try {
    const suite = createIsolationSuite({
      target: httpTarget(leaking.url),
      concurrency: 2,
      rounds: 1,
      plugins: [transferStatePlugin],
    });
    const failReport = await suite.run('/dashboard', scenario);
    console.log('\n=== MULTI-USER: DELIBERATE LEAK (FAIL) ===');
    console.log(formatIsolationReport(failReport));
  } finally {
    await leaking.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
