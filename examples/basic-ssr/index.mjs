import { createServer } from 'node:http';
import {
  createCanary,
  createIsolationSuite,
  formatIsolationReport,
  httpTarget,
} from '@vandanasrenuse/angular-ssr-isolation-core';

/**
 * Starts a minimal local HTTP SSR server for demonstration.
 * Note: `leakingMode` is strictly for local testing—never do this in production.
 */
async function startDemoServer({ leakingMode, canaryA, canaryB }) {
  const server = createServer((req, res) => {
    const auth = req.headers.authorization ?? '';
    const isUserA = auth.includes('synthetic-token-a');
    const isUserB = auth.includes('synthetic-token-b');

    let bodyMarker = 'public-guest-view';
    if (isUserA) {
      bodyMarker = canaryA;
    } else if (isUserB) {
      // Intentional test-only leak: User B receives User A's synthetic canary
      bodyMarker = leakingMode ? canaryA : canaryB;
    }

    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'private, no-store',
      Vary: 'Authorization',
    });
    res.end(`<!doctype html><html><body><p>${bodyMarker}</p></body></html>`);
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

  const users = [
    { id: 'user-a', headers: { Authorization: 'Bearer synthetic-token-a' }, canaries: [canaryA] },
    { id: 'user-b', headers: { Authorization: 'Bearer synthetic-token-b' }, canaries: [canaryB] },
  ];

  // 1. Successful isolated run
  const isolatedServer = await startDemoServer({ leakingMode: false, canaryA, canaryB });
  try {
    const suite = createIsolationSuite({
      target: httpTarget(isolatedServer.url),
      concurrency: 4,
      rounds: 2,
    });
    const passReport = await suite.run('/profile', { expectedStatus: 200, users });
    console.log('=== BASIC SSR: ISOLATED (PASS) ===');
    console.log(formatIsolationReport(passReport));
  } finally {
    await isolatedServer.close();
  }

  // 2. Deliberate test-only leak run
  const leakingServer = await startDemoServer({ leakingMode: true, canaryA, canaryB });
  try {
    const suite = createIsolationSuite({
      target: httpTarget(leakingServer.url),
      concurrency: 2,
      rounds: 1,
    });
    const failReport = await suite.run('/profile', { expectedStatus: 200, users });
    console.log('\n=== BASIC SSR: DELIBERATE LEAK (FAIL) ===');
    console.log(formatIsolationReport(failReport));
  } finally {
    await leakingServer.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
