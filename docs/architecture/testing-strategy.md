# Testing Integration Strategy

> **Status:** Validated (Task 4).

## 1. Guiding Principle

Keep all test-runner integrations **optional**. `@vandanasrenuse/angular-ssr-isolation-core` and `@vandanasrenuse/angular-ssr-isolation-angular` expose async, promise-based APIs returning structured `IsolationReport` objects that work inside any runner.

## 2. Integration Priority

| Test Runner / Tool | Integration Approach | MVP Priority | Rationale |
| :--- | :--- | :---: | :--- |
| **Vitest** | Primary test runner for examples & optional matcher helpers | **1st (MVP)** | Aligns with Angular's Vite/esbuild toolchain, native TypeScript, Node 22.12+ support. |
| **Node.js `node:test`** | Zero-dependency compatibility (`node --test`) | **2nd (MVP)** | Built into Node.js 20+ and 22+; ideal for `@vandanasrenuse/angular-ssr-isolation-core` unit/integration tests. |
| **Playwright** | Optional browser hydration follow-up integration | **Later (Post-MVP)** | Useful after HTTP/SSR MVP is proven; avoids heavy browser binaries in MVP. |
| **Supertest** | Not used as a dependency | **Out of Scope** | Redundant with Node.js native `fetch` and `Request`/`Response`. |
