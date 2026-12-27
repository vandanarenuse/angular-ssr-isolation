import { createCanary } from './canary.ts';
import { startMockSsrServer } from './mock-ssr-server.ts';
import { createIsolationSuite } from './runner.ts';

async function runDemo() {
  const userACanary = createCanary('user-a-email');
  const userBCanary = createCanary('user-b-email');

  const users = [
    {
      id: 'user-a',
      headers: { Authorization: 'Bearer synthetic-token-a' },
      cookies: { sid: 'synthetic-a' },
      canaries: [userACanary],
    },
    {
      id: 'user-b',
      headers: { Authorization: 'Bearer synthetic-token-b' },
      cookies: { sid: 'synthetic-b' },
      canaries: [userBCanary],
    },
  ];

  // 1. Isolated scenario
  const isolatedServer = await startMockSsrServer({
    mode: 'isolated',
    userACanary,
    userBCanary,
  });

  try {
    const suite = createIsolationSuite({
      target: isolatedServer.url,
      concurrency: 4,
      rounds: 2,
    });
    const isolatedReport = await suite.run('/dashboard', {
      users,
      cacheCheck: {
        expectPrivate: true,
        expectedVary: ['Cookie', 'Authorization'],
        verifyAnonymousFollowUp: true,
      },
    });
    console.log('=== SCENARIO 1: ISOLATED MODE ===');
    console.log(JSON.stringify(isolatedReport, null, 2));
  } finally {
    await isolatedServer.close();
  }

  // 2. Deliberately leaking scenario
  const leakingServer = await startMockSsrServer({
    mode: 'leaking',
    userACanary,
    userBCanary,
  });

  try {
    const suite = createIsolationSuite({
      target: leakingServer.url,
      concurrency: 4,
      rounds: 2,
    });
    const leakingReport = await suite.run('/dashboard', {
      users,
      cacheCheck: {
        expectPrivate: true,
        expectedVary: ['Cookie', 'Authorization'],
      },
    });
    console.log('\n=== SCENARIO 2: DELIBERATELY LEAKING MODE ===');
    console.log(JSON.stringify(leakingReport, null, 2));
  } finally {
    await leakingServer.close();
  }
}

runDemo().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
