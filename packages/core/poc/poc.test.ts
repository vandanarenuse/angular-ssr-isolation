import assert from 'node:assert/strict';
import test from 'node:test';
import { validateCacheHeaders } from './cache-validator.ts';
import { createCanary } from './canary.ts';
import { startMockSsrServer } from './mock-ssr-server.ts';
import {
  redactHeaders,
  redactSecret,
  redactText,
  sanitizeRouteForReport,
} from './redact.ts';
import { createIsolationSuite } from './runner.ts';
import { extractTransferState } from './transfer-state.ts';

test('1. Canary generation produces unique high-entropy synthetic markers', () => {
  const c1 = createCanary('User Email!');
  const c2 = createCanary('User Email!');
  assert.match(c1, /^iso_canary_user-email_[0-9a-f]{24}$/);
  assert.match(c2, /^iso_canary_user-email_[0-9a-f]{24}$/);
  assert.notEqual(c1, c2);
});

test('2. Isolated mode: User A PASS, User B PASS, Overall PASS', async () => {
  const userACanary = createCanary('alice');
  const userBCanary = createCanary('bob');
  const server = await startMockSsrServer({
    mode: 'isolated',
    userACanary,
    userBCanary,
  });

  try {
    const suite = createIsolationSuite({
      target: server.url,
      concurrency: 4,
      rounds: 2,
    });
    const report = await suite.run('/profile', {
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

    assert.equal(report.passed, true);
    assert.equal(report.findings.length, 0);
    assert.deepEqual(
      report.userResults.map((u) => [u.userId, u.status]),
      [
        ['user-a', 'PASS'],
        ['user-b', 'PASS'],
      ],
    );
  } finally {
    await server.close();
  }
});

test('3. Deliberate leakage mode: User A PASS, User B FAIL, Overall FAIL', async () => {
  const userACanary = createCanary('alice');
  const userBCanary = createCanary('bob');
  const server = await startMockSsrServer({
    mode: 'leaking',
    userACanary,
    userBCanary,
  });

  try {
    const suite = createIsolationSuite({
      target: server.url,
      concurrency: 2,
      rounds: 1,
    });
    const report = await suite.run('/profile', {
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
    });

    assert.equal(report.passed, false);
    const userA = report.userResults.find((u) => u.userId === 'user-a');
    const userB = report.userResults.find((u) => u.userId === 'user-b');
    assert.equal(userA?.status, 'PASS');
    assert.equal(userB?.status, 'FAIL');
    assert.ok(
      report.findings.some(
        (f) =>
          f.code === 'HTML_CANARY_LEAK' &&
          f.violatedUserBoundary === 'user-a' &&
          f.observedInUser === 'user-b',
      ),
    );
  } finally {
    await server.close();
  }
});

test('4. Concurrent request execution dispatches all rounds across users', async () => {
  const userACanary = createCanary('alice');
  const userBCanary = createCanary('bob');
  const server = await startMockSsrServer({
    mode: 'isolated',
    userACanary,
    userBCanary,
  });

  try {
    const suite = createIsolationSuite({
      target: server.url,
      concurrency: 6,
      rounds: 5,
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
    });

    assert.equal(report.passed, true);
    assert.equal(report.totalRequests, 10);
    assert.equal(report.userResults[0]?.requestsSent, 5);
    assert.equal(report.userResults[1]?.requestsSent, 5);
  } finally {
    await server.close();
  }
});

test('5. TransferState canary detection flags leaks inside <script id="ng-state">', async () => {
  const userACanary = createCanary('alice-ts');
  const userBCanary = createCanary('bob-ts');
  const server = await startMockSsrServer({
    mode: 'leaking',
    userACanary,
    userBCanary,
    leakOnlyInTransferState: true,
  });

  try {
    const suite = createIsolationSuite({
      target: server.url,
      concurrency: 2,
      rounds: 1,
    });
    const report = await suite.run('/profile', {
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
    });

    assert.equal(report.passed, false);
    assert.ok(
      report.findings.some(
        (f) =>
          f.code === 'TRANSFER_STATE_CANARY_LEAK' &&
          f.violatedUserBoundary === 'user-a' &&
          f.observedInUser === 'user-b',
      ),
    );
  } finally {
    await server.close();
  }
});

test('6. Missing or malformed TransferState is handled cleanly', () => {
  const missing = extractTransferState('<html><body>No state</body></html>');
  assert.equal(missing.status, 'not_found');
  assert.equal(missing.data, null);

  const malformed = extractTransferState(
    '<script id="ng-state" type="application/json">{bad-json</script>',
  );
  assert.equal(malformed.status, 'malformed');
  assert.equal(malformed.data, null);
  assert.ok(malformed.error);

  const arrayPayload = extractTransferState(
    '<script id="ng-state" type="application/json">[1,2,3]</script>',
  );
  assert.equal(arrayPayload.status, 'malformed');
});

test('7. Cache-Control validation detects public/missing private directives', () => {
  const unsafeHeaders = new Headers({
    'cache-control': 'public, max-age=60',
  });
  const findings = validateCacheHeaders('/profile', 'user-a', unsafeHeaders, {
    expectPrivate: true,
  });
  assert.equal(findings.length, 1);
  assert.equal(findings[0]?.code, 'CACHE_CONTROL_UNSAFE');

  const safeHeaders = new Headers({
    'cache-control': 'private, no-store',
  });
  const safeFindings = validateCacheHeaders('/profile', 'user-a', safeHeaders, {
    expectPrivate: true,
  });
  assert.equal(safeFindings.length, 0);
});

test('8. Vary validation detects missing expected headers (case-insensitive)', () => {
  const missingVary = new Headers({
    'cache-control': 'private, no-store',
    vary: 'Accept-Encoding',
  });
  const findings = validateCacheHeaders('/profile', 'user-a', missingVary, {
    expectedVary: ['Cookie', 'Authorization'],
  });
  assert.equal(findings.length, 1);
  assert.equal(findings[0]?.code, 'VARY_HEADER_MISSING');

  const validVary = new Headers({
    'cache-control': 'private, no-store',
    vary: 'cookie, authorization, accept-encoding',
  });
  const validFindings = validateCacheHeaders('/profile', 'user-a', validVary, {
    expectedVary: ['Cookie', 'Authorization'],
  });
  assert.equal(validFindings.length, 0);
});

test('9. Sensitive-value redaction prevents raw secrets/canaries in reports', async () => {
  const secretToken = 'Bearer super-secret-synthetic-token-xyz';
  const redactedHdrs = redactHeaders({
    Authorization: secretToken,
    Cookie: 'sid=synthetic-session-9999',
    Accept: 'text/html',
  });
  assert.ok(!redactedHdrs['Authorization'].includes('super-secret'));
  assert.ok(!redactedHdrs['Cookie'].includes('synthetic-session'));
  assert.equal(redactedHdrs['Accept'], 'text/html');

  const userACanary = createCanary('secret-alice');
  const userBCanary = createCanary('secret-bob');
  assert.ok(!redactText(`Leaked ${userACanary}`, [userACanary]).includes(userACanary));
  assert.ok(!redactSecret(userACanary).includes(userACanary));

  const server = await startMockSsrServer({
    mode: 'leaking',
    userACanary,
    userBCanary,
  });
  try {
    const suite = createIsolationSuite({
      target: server.url,
      concurrency: 2,
      rounds: 1,
    });
    const report = await suite.run('/profile', {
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
    });
    const serializedReport = JSON.stringify(report);
    assert.ok(!serializedReport.includes(userACanary));
    assert.ok(!serializedReport.includes(userBCanary));
    assert.ok(!serializedReport.includes('synthetic-token-a'));
  } finally {
    await server.close();
  }
});

test('10. Regression: anonymous follow-up shared-response leak is detected', async () => {
  const userACanary = createCanary('alice-anon-leak');
  const userBCanary = createCanary('bob');
  const server = await startMockSsrServer({
    mode: 'isolated',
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
    const report = await suite.run('/profile', {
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

    assert.equal(report.passed, false);
    assert.ok(
      report.findings.some(
        (f) =>
          f.code === 'ANONYMOUS_SHARED_RESPONSE_LEAK' &&
          f.violatedUserBoundary === 'user-a' &&
          f.observedInUser === 'anonymous',
      ),
    );
  } finally {
    await server.close();
  }
});

test('11. Audit: duplicate/empty ng-state, nested values, and non-double-counted TransferState leaks', async () => {
  const dup = extractTransferState(
    '<script id="ng-state" type="application/json">{}</script><script id="ng-state" nonce="abc">{}</script>',
  );
  assert.equal(dup.status, 'malformed');
  assert.match(dup.error ?? '', /Duplicate/);

  const empty = extractTransferState('<script id="ng-state">   </script>');
  assert.equal(empty.status, 'malformed');

  const nested = extractTransferState(
    '<script data-custom="1" id="ng-state" type="application/json">{"user":{"nested":{"token":"ok"}}}</script>',
  );
  assert.equal(nested.status, 'ok');

  const userACanary = createCanary('alice-ts-only');
  const userBCanary = createCanary('bob-ts-only');
  const server = await startMockSsrServer({
    mode: 'leaking',
    userACanary,
    userBCanary,
    leakOnlyInTransferState: true,
  });

  try {
    const suite = createIsolationSuite({
      target: server.url,
      concurrency: 2,
      rounds: 1,
    });
    const report = await suite.run('/profile', {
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
    });
    assert.ok(report.findings.some((f) => f.code === 'TRANSFER_STATE_CANARY_LEAK'));
    assert.ok(!report.findings.some((f) => f.code === 'HTML_CANARY_LEAK'));
  } finally {
    await server.close();
  }
});

test('12. Audit: SHA-256 fingerprint exposes zero secret characters & strips route query params', () => {
  const shortPin = '9876';
  const fp = redactSecret(shortPin);
  assert.ok(!fp.includes('9876'));
  assert.ok(!fp.includes('876'));
  assert.match(fp, /^\[REDACTED:len=4,sha256=[0-9a-f]{8}\]$/);

  assert.equal(
    sanitizeRouteForReport('/callback?token=secret123#frag'),
    '/callback',
  );
});

test('13. Audit: unreachable target produces HTTP_REQUEST_ERROR without throwing', async () => {
  const suite = createIsolationSuite({
    target: 'http://127.0.0.1:1',
    concurrency: 1,
    rounds: 1,
    timeoutMs: 500,
  });
  const report = await suite.run('/profile?token=do-not-log', {
    users: [{ id: 'user-a', canaries: [createCanary('a')] }],
  });
  assert.equal(report.passed, false);
  assert.equal(report.findings[0]?.code, 'HTTP_REQUEST_ERROR');
  assert.equal(report.findings[0]?.route, '/profile');
});
