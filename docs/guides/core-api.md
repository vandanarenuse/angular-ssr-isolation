# Core API Guide (`@vandanasrenuse/angular-ssr-isolation-core`)

`@vandanasrenuse/angular-ssr-isolation-core` is framework-independent and has zero Angular or runtime dependencies.

## Execution Targets

Choose the target matching how you run your SSR server:

- **`httpTarget(baseUrl, { timeoutMs? })`:** Sends real HTTP `GET` requests using Node's `fetch` with `AbortSignal.timeout` (default `5000 ms`).
- **`handlerTarget(handler, { baseUrl? })`:** Calls an in-process `(request: Request) => Promise<Response> | Response` handler directly.

```ts
import { httpTarget, handlerTarget } from '@vandanasrenuse/angular-ssr-isolation-core';

const http = httpTarget('http://localhost:4000', { timeoutMs: 3000 });
const inProcess = handlerTarget((req) => myServerHandler(req));
```

## Synthetic Canaries (`createCanary`)

`createCanary(label)` uses `node:crypto` (`randomBytes(12)`) to generate unique synthetic markers such as `iso_canary_alice_9f...`.

## Isolation Suite (`createIsolationSuite`)

```ts
const suite = createIsolationSuite({
  target: httpTarget('http://localhost:4000'),
  concurrency: 4, // parallel requests per batch (default: 4)
  rounds: 3,      // rounds per user (default: 3)
  plugins: [],    // optional IsolationPlugin[]
});

const report = await suite.run('/dashboard', {
  users: [
    { id: 'user-a', cookies: { sid: 'synthetic-a' }, canaries: [canaryA] },
    { id: 'user-b', cookies: { sid: 'synthetic-b' }, canaries: [canaryB] },
  ],
  expectedStatus: 200, // default is 200; accepts number | number[] (e.g. [200, 204])
  cacheCheck: {
    expectPrivate: true,
    expectedVary: ['Cookie', 'Authorization'],
    verifyAnonymousFollowUp: true,
  },
});
```

## Explainable Reports (`formatIsolationReport`)

Use `formatIsolationReport(report)` to convert an `IsolationReport` into a deterministic, redacted diagnostic summary with remediation guidance:

```ts
import { formatIsolationReport } from '@vandanasrenuse/angular-ssr-isolation-core';

if (!report.passed) {
  console.error(formatIsolationReport(report));
}
```

Example output:

```text
SSR Isolation Report: FAIL
Route: /profile
Total Requests: 2

User Summary:
- user-a: PASS (requests: 1, findings: 0)
- user-b: FAIL (requests: 1, findings: 1)

Findings (1):
1. [ERROR] HTML_CANARY_LEAK - Cross-User HTML Canary Leakage
   Why: User "user-b" received HTML containing synthetic canary belonging to "user-a".
   Scope: observedInUser=user-b, violatedUserBoundary=user-a, route=/profile
   Details: leakedCanaryFingerprint=[REDACTED:len=41,sha256=a34c829a]
   Remediation: Inspect SSR data handling, shared singletons, module-level state, and per-request response isolation.
```

## Plugin Contract (`IsolationPlugin`)

Adapters implement `IsolationPlugin`:
- `name`: Plugin identifier.
- `transformBodyForHtmlCheck?(body)`: Optional hook to strip framework-specific script blocks before Core checks HTML for canaries.
- `inspectResponse(context)`: Returns `IsolationFinding[]` for the response.
