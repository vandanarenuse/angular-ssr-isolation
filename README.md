# Angular SSR Isolation

A developer-friendly Server-Side Rendering (SSR) isolation testing toolkit for Node.js/TypeScript and Angular. It helps teams detect cross-user data leakage, `TransferState` contamination, and unsafe response caching through reproducible concurrent SSR tests.

> **Current Maturity:** Pre-1.0 (`0.2.0` release preparation; published packages available on npm under `@vandanasrenuse/angular-ssr-isolation-core` and `@vandanasrenuse/angular-ssr-isolation-angular`). Built and verified on **Node.js `v22.22.3`** and **Angular `22.3.x`**.

## Package Overview

- **`@vandanasrenuse/angular-ssr-isolation-core`** ([packages/core](packages/core)): Framework-independent Node.js/TypeScript engine for synthetic user sessions, concurrent `httpTarget` / `handlerTarget` execution, canary HTML comparison, `Cache-Control`/`Vary` validation, and SHA-256 redacted diagnostic reports.
- **`@vandanasrenuse/angular-ssr-isolation-angular`** ([packages/angular](packages/angular)): Angular SSR `IsolationPlugin` (`angularTransferState()`, `extractTransferState()`) using `parse5` to inspect `<script id="...-state">` payloads without duplicating HTML leak findings.
- **`apps/demo-angular`** ([apps/demo-angular](apps/demo-angular)): Standalone Angular 22 SSR demo verifying isolated and deliberate leak modes end-to-end.

## Installation (Local Workspace)

```bash
npm install
npm run build
```

## Quick-Start Example

```ts
import { createCanary, createIsolationSuite, httpTarget } from '@vandanasrenuse/angular-ssr-isolation-core';
import { angularTransferState } from '@vandanasrenuse/angular-ssr-isolation-angular';

const canaryA = createCanary('alice');
const canaryB = createCanary('bob');

const suite = createIsolationSuite({
  target: httpTarget('http://localhost:4000'),
  concurrency: 4,
  rounds: 2,
  plugins: [angularTransferState()],
});

const report = await suite.run('/profile', {
  users: [
    { id: 'user-a', headers: { Authorization: 'Bearer synthetic-token-a' }, canaries: [canaryA] },
    { id: 'user-b', headers: { Authorization: 'Bearer synthetic-token-b' }, canaries: [canaryB] },
  ],
  cacheCheck: { expectPrivate: true, expectedVary: ['Cookie', 'Authorization'], verifyAnonymousFollowUp: true },
});
```

## Quick Commands

```bash
npm run build        # Build @vandanasrenuse/angular-ssr-isolation-core and @vandanasrenuse/angular-ssr-isolation-angular
npm run build:demo   # Build Angular 22 SSR demo (apps/demo-angular)
npm run test         # Run Core and Angular package tests (Vitest)
npm run test:e2e     # Run E2E tests against the real Angular 22 SSR server
npm run serve:demo   # Start demo SSR server on http://localhost:4000
node examples/basic-ssr/index.mjs
node examples/multi-user-isolation/index.mjs
```

## Supported & Verified Environment

- **Node.js:** `>=22.12.0` (verified on `v22.22.3`, Windows; CI baseline pinned to `22.22.3` on `ubuntu-latest`). Node.js 20.19+ is **deferred/unverified** because `vitest@5.1.2` (`^22.12.0`) and Angular 22 (`^22.22.3`) require Node.js 22+.
- **Angular:** Verified on **Angular 22** (`@angular/core` `^22.3.0`, `@angular/ssr` `^22.3.2`). Angular 17–21 compatibility is not yet verified.
- **Test Runners:** Vitest `5.x` and Node.js built-in `node:test`.

## Continuous Integration (`.github/workflows/ci.yml`)

Every `push`, `pull_request` (targeting `main` / `master`), and manual `workflow_dispatch` runs the full verification pipeline on `ubuntu-latest` with Node.js `22.22.3` and minimal `contents: read` permissions:

1. `npm ci`
2. `npm run build`
3. `npm test`
4. `node --test packages/core/poc/poc.test.ts`
5. `npm run build:demo`
6. `npm run test:e2e`
7. `node examples/basic-ssr/index.mjs`
8. `node examples/multi-user-isolation/index.mjs`

## Developer Guides & Examples

- [Getting Started](docs/guides/getting-started.md)
- [Core API Guide](docs/guides/core-api.md)
- [Angular SSR Integration Guide](docs/guides/angular-ssr-integration.md)
- [Multi-User Isolation Guide](docs/guides/multi-user-isolation.md)
- [Security & Limitations](docs/guides/security-and-limitations.md)
- [Troubleshooting](docs/guides/troubleshooting.md)
- Examples: [Basic SSR](examples/basic-ssr/README.md) | [Multi-User Isolation](examples/multi-user-isolation/README.md)

## Security Disclaimer

Passing isolation tests verifies **only** the tested routes, concurrency settings, HTTP headers, and developer-supplied synthetic canary markers. It does **not** prove universal application security or internal cache-key collision safety. Never use real user credentials or PII in isolation tests.

## License

[MIT](LICENSE) — Copyright (c) 2026 Bluebenz Digitization
