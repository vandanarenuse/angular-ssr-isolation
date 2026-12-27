# QA Test Plan — Angular SSR Isolation

> **Date:** 2026-12-28
> **Baseline:** Node.js `v22.22.3`, Angular `22.3.x`, TypeScript `6.0.2`, Vitest `5.1.2`.

## 1. Audit Scope

- **Core (`packages/core/src/`):** `canary.ts`, `redact.ts`, `cache-validator.ts`, `targets.ts`, `evaluator.ts`, `runner.ts`, `types.ts`, `index.ts`.
- **Angular Adapter (`packages/angular/src/`):** `transfer-state.ts`, `plugin.ts`, `types.ts`, `index.ts`.
- **Demo & E2E (`apps/demo-angular/`):** `server.ts`, `profile.ts`, `ssr-isolation.e2e.test.ts`.
- **Examples & CI:** `examples/basic-ssr`, `examples/multi-user-isolation`, `.github/workflows/ci.yml`.
- **Packaging:** `@vandanasrenuse/angular-ssr-isolation-core` and `@vandanasrenuse/angular-ssr-isolation-angular` tarballs.

## 2. Test Matrix

| Area | Positive Scenarios | Negative & Edge-Case Scenarios |
| :--- | :--- | :--- |
| **Canary Generation** | Unique canaries per user/call, label sanitization | Empty label, 5000-char label, special chars, Unicode, runtime non-string input |
| **Redaction** | `Authorization`, `Cookie`, `Set-Cookie`, `X-Api-Key`, SHA-256 fingerprint | Short/long/Unicode secrets, multiple secrets in one message, query params & `#fragments`, empty/malformed inputs |
| **Cache Validation** | `private`, `no-store`, case-insensitive `Vary`, multiple `Vary` values | `public`, `s-maxage`, missing `Cache-Control`, invalid/duplicate directives, missing/wildcard `Vary: *` |
| **Execution Targets** | `httpTarget` & `handlerTarget` concurrent 200 OK responses | Connection refused, timeout, aborted requests, HTTP 400/401/403/404/500/503, handler exceptions, invalid handler return, empty/large/non-JSON bodies |
| **Isolation Evaluator & Runner** | Isolated multi-user responses, 2/10/25/50 concurrent users | Cross-user HTML leak, multiple leaked canaries, anonymous leak, empty `users` array, duplicate `user.id`, `NaN`/`Infinity` concurrency/rounds |
| **TransferState & Plugins** | Valid `ng-state`, nested objects/arrays/primitives, `appIds`, `scriptId` | Missing/empty/malformed/duplicate scripts, broken HTML, `\u003C`/`&q;` escapes, plugin exceptions, invalid plugin return, empty `appId` |
| **Angular 22 SSR E2E** | Isolated User A/B/Anonymous, `ng-state`, `private, no-store`, `Vary` | `leak-both`, `leak-transfer-state-only`, `unsafe-public`, unknown routes, invalid `Host`, concurrent bursts, server shutdown mid-flight |
