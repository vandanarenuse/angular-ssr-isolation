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
  cacheCheck: {
    expectPrivate: true,
    expectedVary: ['Cookie', 'Authorization'],
    verifyAnonymousFollowUp: true,
  },
});
```

## Plugin Contract (`IsolationPlugin`)

Adapters implement `IsolationPlugin`:
- `name`: Plugin identifier.
- `transformBodyForHtmlCheck?(body)`: Optional hook to strip framework-specific script blocks before Core checks HTML for canaries.
- `inspectResponse(context)`: Returns `IsolationFinding[]` for the response.
