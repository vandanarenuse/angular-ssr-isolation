# Library Comparison & Ecosystem Research

> **Research Date:** 2026-12-28
> **Status:** Completed (Research-only; no package code implemented or dependencies installed).
> **Evidence Standard:** This document strictly separates **Verified Facts** (directly observed from `registry.npmjs.org`, `api.npmjs.org`, `api.github.com`, `raw.githubusercontent.com`, and official Angular/CVE advisories), **Observations**, **Assumptions**, and **Unverified Findings / Research Gaps**.

---

## 1. Executive Summary

An investigation of **28 npm packages** across 12 categories, **9 prioritized GitHub repositories** (including source-file inspection), official Angular SSR documentation (v17–v22), and documented Angular SSR security advisories (`CVE-2025-59052`, `CVE-2025-62427`, `CVE-2026-27739`, `CVE-2026-44437`, `CVE-2026-54266`, `CVE-2026-68945`) confirms a genuine tooling gap:

- **Existing tools cover adjacent layers, not SSR isolation testing:**
  - `@angular/ssr` and `@angular/platform-server` provide the runtime rendering engine and security fixes, not an automated cross-user isolation test harness.
  - `@neuralangular/angular-ssr` provides runtime request-context and cache-policy helpers (`defineNeuralRequestDomains`, `neuralCache`), not a testing runner.
  - `ngcompass` and `angular-eslint` perform static analysis (e.g., `no-document-access`), which cannot detect runtime concurrency race conditions, `TransferState` collisions, or live cache-key leaks.
  - `vitest`, `jest`, `supertest`, and `playwright` are general-purpose test runners/clients; developers must manually hand-roll concurrent multi-user canary requests, `<script id="ng-state">` parsing, and cross-user diffing.
  - `artillery`, `autocannon`, and `loadtest` focus on throughput/latency load testing, not semantic HTML/TransferState leakage assertions.

**Recommendation:** **Conditional GO** — Build a focused **Angular-first SSR Isolation Test Runner** (`packages/angular`) backed by a lightweight, framework-independent Node.js HTTP/canary-diffing core (`packages/core`) that integrates cleanly with `vitest`, `playwright`, and `node:test`.

---

## 2. Research Methodology

1. **npm Ecosystem Inventory (Phase 1):** Queried `https://registry.npmjs.org/<pkg>` and `https://api.npmjs.org/downloads/point/{last-week,last-month}/<pkg>` on 2026-12-28 for 28 packages across Angular SSR, caching, request context, HTTP testing, concurrency/load testing, and static analysis.
2. **GitHub Repository Inspection (Phase 2):** Queried `https://api.github.com/repos/<owner>/<repo>` and inspected source files via `raw.githubusercontent.com` for 9 prioritized repositories (`joshuacba08/neural-angular`, `angular/angular`, `angular/angular-cli`, `microsoft/playwright`, `vitest-dev/vitest`, `ladjs/supertest`, `artilleryio/artillery`, `angular-eslint/angular-eslint`, `RoadmapDevelop/ngcompass`).
3. **Official Angular & Security Research (Phases 3–4):** Reviewed Angular v17–v22 SSR documentation (`angular.dev`) and published CVE/GHSA advisories for Angular SSR, `HttpTransferCache`, `TransferState`, and proxy header handling.
4. **Comparison, Differentiation & Feasibility (Phases 5–7):** Evaluated feature overlap, developer ergonomics, Node.js 22 / Windows / CI compatibility, and go/no-go viability.

---

## 3. npm Competitor Inventory (Verified Facts)

All versions, publication dates, download counts, licenses, and engine fields below were retrieved directly from `registry.npmjs.org` and `api.npmjs.org` on **2026-12-28**. Unavailable fields are marked `Not published`.

### 3.1 Angular SSR & Core Runtime

| Package | Latest | Published | Weekly Downloads | Monthly Downloads | Node Engines | License | Repository |
| :--- | :--- | :--- | ---: | ---: | :--- | :--- | :--- |
| [@angular/ssr](https://www.npmjs.com/package/@angular/ssr) | `22.3.2` | 2026-12-16 | 840,368 | 3,712,076 | `Not published` | MIT | `angular/angular-cli` |
| [@angular/platform-server](https://www.npmjs.com/package/@angular/platform-server) | `22.3.4` | 2026-12-17 | 1,098,833 | 5,030,979 | `^22.22.3 \|\| ^24.15.0 \|\| >=26.0.0` | MIT | `angular/angular` |
| [@angular/core](https://www.npmjs.com/package/@angular/core) | `22.3.4` | `Not fetched` | 7,696,609 | 37,027,944 | `^22.22.3 \|\| ^24.15.0 \|\| >=26.0.0` | MIT | `angular/angular` |
| [@angular/build](https://www.npmjs.com/package/@angular/build) | `22.3.2` | `Not fetched` | 6,096,803 | 29,687,354 | `^22.22.3 \|\| ^24.15.0 \|\| >=26.0.0` | MIT | `angular/angular-cli` |
| [@neuralangular/angular-ssr](https://www.npmjs.com/package/@neuralangular/angular-ssr) | `0.3.0` | 2026-12-11 | 32 | 392 | `>=22.12.0` | MIT | `joshuacba08/neural-angular` |
| [@nguniversal/express-engine](https://www.npmjs.com/package/@nguniversal/express-engine) | `16.2.0` | 2023-08-11 | 29,662 | 146,127 | `^16.14.0 \|\| >=18.10.0` | MIT | `angular/universal` (deprecated) |
| [@nguniversal/common](https://www.npmjs.com/package/@nguniversal/common) | `16.2.0` | 2023-08-11 | 29,309 | 146,520 | `^16.14.0 \|\| >=18.10.0` | MIT | `angular/universal` (deprecated) |

### 3.2 Caching & Request Context

| Package | Latest | Published | Weekly Downloads | Monthly Downloads | Node Engines | License | Repository |
| :--- | :--- | :--- | ---: | ---: | :--- | :--- | :--- |
| [ng-http-caching](https://www.npmjs.com/package/ng-http-caching) | `22.6.2` | 2026-12-15 | 3,059 | 15,587 | `Not published` | MIT | `nigrosimone/ng-http-caching` |
| [@rx-angular/isr](https://www.npmjs.com/package/@rx-angular/isr) | `22.0.1` | `Not fetched` | 652 | 3,694 | `Not published` | MIT | `rx-angular/rx-angular` |
| [@ngneat/cashew](https://www.npmjs.com/package/@ngneat/cashew) | `5.3.0` | `Not fetched` | 11,950 | 90,351 | `Not published` | MIT | `ngneat/cashew` |
| [@ngx-ssr/cache](https://www.npmjs.com/package/@ngx-ssr/cache) | `1.2.1` | 2023-05-07 | 98 | 575 | `Not published` | `Not published` | `Not published` |
| [@ngx-utils/cache](https://www.npmjs.com/package/@ngx-utils/cache) | `2.0.4` | 2018-03-26 | 6 | 226 | `Not published` | MIT | `ngx-utils/cache` |
| [@frontkit-ng/signal-http-cache](https://www.npmjs.com/package/@frontkit-ng/signal-http-cache) | `0.6.0` | `Not fetched` | 22 | 150 | `Not published` | MIT | `frontkit-ng/signal-http-cache` |
| [nestjs-cls](https://www.npmjs.com/package/nestjs-cls) | `7.1.0` | `Not fetched` | 1,827,675 | `Not available` | `>=22` | MIT | `Papooch/nestjs-cls` |
| [express-http-context](https://www.npmjs.com/package/express-http-context) | `2.0.1` | `Not fetched` | `Not available` | `Not available` | `>=14.8.0` | MIT | `skonves/express-http-context` |

### 3.3 Testing, HTTP Clients, Load Testing & Static Analysis

| Package | Latest | Published | Weekly Downloads | Monthly Downloads | Node Engines | License | Repository |
| :--- | :--- | :--- | ---: | ---: | :--- | :--- | :--- |
| [playwright](https://www.npmjs.com/package/playwright) | `1.66.1` | 2026-12-17 | 198,413,670 | 829,079,716 | `>=20` | Apache-2.0 | `microsoft/playwright` |
| [@playwright/test](https://www.npmjs.com/package/@playwright/test) | `1.66.1` | 2026-12-17 | 132,245,473 | 588,996,164 | `>=20` | Apache-2.0 | `microsoft/playwright` |
| [vitest](https://www.npmjs.com/package/vitest) | `5.1.2` | 2026-11-25 | 206,473,042 | 866,190,933 | `^22.12.0 \|\| ^24.0.0 \|\| >=26.0.0` | MIT | `vitest-dev/vitest` |
| [jest](https://www.npmjs.com/package/jest) | `30.5.2` | `Not fetched` | 53,974,561 | 260,761,695 | `^18.14.0 \|\| ^20.0.0 \|\| ^22.0.0 \|\| >=24.0.0` | MIT | `jestjs/jest` |
| [supertest](https://www.npmjs.com/package/supertest) | `7.3.2` | 2026-11-07 | 25,840,758 | 118,854,061 | `>=14.18.0` | MIT | `ladjs/supertest` |
| [msw](https://www.npmjs.com/package/msw) | `3.0.13` | `Not fetched` | 33,388,362 | 157,265,095 | `>=22.12.0` | MIT | `mswjs/msw` |
| [undici](https://www.npmjs.com/package/undici) | `8.14.1` | `Not fetched` | 380,015,419 | 1,612,347,781 | `>=22.19.0` | MIT | `nodejs/undici` |
| [artillery](https://www.npmjs.com/package/artillery) | `2.0.34` | 2026-08-14 | 411,397 | 1,956,065 | `>= 22.18.0` | MPL-2.0 | `artilleryio/artillery` |
| [autocannon](https://www.npmjs.com/package/autocannon) | `9.0.0` | 2026-11-06 | 892,112 | 4,375,391 | `Not published` | MIT | `mcollina/autocannon` |
| [loadtest](https://www.npmjs.com/package/loadtest) | `8.2.1` | `Not fetched` | 34,065 | 203,957 | `>=16` | MIT | `alexfernandez/loadtest` |
| [angular-eslint](https://www.npmjs.com/package/angular-eslint) | `22.9.0` | 2026-12-22 | 2,746,975 | 13,590,887 | `Not published` | MIT | `angular-eslint/angular-eslint` |
| [ngcompass](https://www.npmjs.com/package/ngcompass) | `0.3.0` | 2026-12-13 | 802 | 6,648 | `^20.19.0 \|\| >=22.12.0` | MIT | `RoadmapDevelop/ngcompass` |
| [eslint-plugin-security](https://www.npmjs.com/package/eslint-plugin-security) | `4.2.1` | `Not fetched` | 4,936,755 | 23,597,233 | `^18.18.0 \|\| ^20.9.0 \|\| >=21.1.0` | Apache-2.0 | `eslint-community/eslint-plugin-security` |

---

## 4. GitHub Repository Comparison (Verified Facts)

Metadata retrieved from `api.github.com` on **2026-12-28**:

| Repository | Stars | Open Issues | Latest Release | Last Push | License | Primary Role |
| :--- | ---: | ---: | :--- | :--- | :--- | :--- |
| [joshuacba08/neural-angular](https://github.com/joshuacba08/neural-angular) | 0 | 10 | `None` | 2026-12-26 | MIT | Angular UI, SSR helpers, deployment adapters |
| [angular/angular](https://github.com/angular/angular) | 101,642 | 726 | `v22.3.4` | 2026-12-24 | MIT | Core Angular framework & `@angular/platform-server` |
| [angular/angular-cli](https://github.com/angular/angular-cli) | 27,019 | 268 | `v22.3.2` | 2026-12-23 | MIT | Angular CLI & `@angular/ssr` |
| [microsoft/playwright](https://github.com/microsoft/playwright) | 103,608 | 37 | `v1.66.1` | 2026-12-27 | Apache-2.0 | Cross-browser E2E & HTTP API testing |
| [vitest-dev/vitest](https://github.com/vitest-dev/vitest) | 17,698 | 435 | `v5.1.2` | 2026-12-26 | MIT | Vite-powered unit/integration test runner |
| [ladjs/supertest](https://github.com/ladjs/supertest) | 14,416 | 4 | `v7.3.2` | 2026-12-05 | MIT | Node.js HTTP server assertion library |
| [artilleryio/artillery](https://github.com/artilleryio/artillery) | 9,139 | 491 | `artillery-2.0.34` | 2026-12-08 | MPL-2.0 | Load & performance testing platform |
| [angular-eslint/angular-eslint](https://github.com/angular-eslint/angular-eslint) | 1,793 | 25 | `v22.9.0` | 2026-12-25 | MIT | ESLint tooling for Angular |
| [RoadmapDevelop/ngcompass](https://github.com/RoadmapDevelop/ngcompass) | 9 | 1 | `None` | 2026-12-13 | MIT | Angular static analysis CLI |

### Source-Code Inspection Findings

1. **`joshuacba08/neural-angular` (`packages/ssr/src/`):**
   - Inspected `index.ts`, `lib/cache/index.ts`, `lib/request/request-context.ts`, `lib/rendering/index.ts`.
   - `cache/index.ts` implements HTTP `Cache-Control` / `Vary` / `ETag` policy serialization and validation (`neuralCache`, `resolveCachePolicy`, `validateCachePolicy` — blocking invalid combinations like `public` + `no-store` or `private` + `s-maxage`).
   - `request/request-context.ts` implements `defineNeuralRequestDomains` and `NeuralRequestContext` for multi-domain host/locale resolution and proxy header trust.
   - **Limitation:** It is a runtime application helper library, not an SSR isolation test runner or cross-request leak detector.
2. **`angular/angular-cli` (`packages/angular/ssr/src/app-engine.ts`):**
   - Inspected `AngularAppEngine`: exposes `allowedHosts` and `trustProxyHeaders` (default `false`), plus `validateHeaders`, `validateUrl`, and `sanitizeRequestHeaders`.
   - **Limitation:** Provides server-side request handling and security guards, not an automated isolation verification suite for application code.
3. **`RoadmapDevelop/ngcompass` (`src/rules/angular/`):**
   - Inspected rule directories `ssr/` (`no-document-access`, `prefer-after-render-over-after-view-init`) and `security/` (`no-bypass-sanitization`, `template-no-unsafe-bindings`).
   - **Limitation:** Static AST/template analysis only; does not execute SSR requests or test runtime concurrency/cache isolation.

---

## 5. Official Angular API Investigation (v17–v22)

- **Angular 17:** `@angular/ssr` replaced deprecated `@nguniversal/*` packages; non-destructive hydration became stable; Vite/esbuild application builder introduced.
- **Angular 18:** Added `withEventReplay()` for hydrating early user interactions; improved server-side global handling.
- **Angular 19:** Introduced incremental hydration (developer preview) with `@defer`; introduced `ServerRoute` / `RenderMode` (`Server`, `Client`, `Prerender`) and request context DI tokens (`REQUEST`, `RESPONSE_INIT`, `REQUEST_CONTEXT` in `@angular/core`).
- **Angular 20–21:** Incremental hydration graduated to stable; hybrid rendering streamlined; critical security architecture updates for **CVE-2025-59052** (removed global platform injector; `getPlatform()` returns `null` on server; `BootstrapContext` required for `bootstrapApplication`) and **CVE-2025-62427** (URL resolution SSRF fix).
- **Angular 22:** Modernized default incremental hydration and phased out legacy Webpack SSR templates; `AngularAppEngine` enforces `allowedHosts` and `trustProxyHeaders` (default `false`); `HttpTransferCache` (`withHttpTransferCacheOptions`) patched for **CVE-2026-54266** and **CVE-2026-68945**.

---

## 6. Security Problem Analysis

| Risk Category | Documented Source / CVE | Affected Scope | Root Cause | Existing Fix / Mitigation | Can Automated Testing Reproduce? |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Cross-request state leakage / race condition** | `CVE-2025-59052` (`GHSA-68x2-mx4q-78m7`, CWE-362) | `@angular/platform-server` (16–21 pre-patch), `@angular/ssr` (17–21 pre-patch) | Module-scoped global platform injector shared across concurrent SSR requests. | Upgrade to patched Angular (`18.2.14+`, `19.2.15+`, `20.3.0+`, `21.0.0-next.3+`); pass explicit `BootstrapContext`. | **Yes** — Concurrent requests with distinct user tokens/headers can expose cross-request HTML/state bleed. |
| **Shared mutable state (app-level)** | Angular / Node.js SSR patterns; e.g., `@frontkit-ng/signal-http-cache` docs | App singletons, module-level caches | Mutable module-level variables or non-request-scoped caches shared across requests. | Store per-request state in DI (`REQUEST`/`REQUEST_CONTEXT`) or `AsyncLocalStorage`, never module globals. | **Yes** — Concurrent requests with canary user values detect leaked state in HTML or `TransferState`. |
| **TransferState hash collision** | `CVE-2026-54266` | `@angular/common` (`HttpTransferCache`) | Weak 32-bit rolling hash for `TransferState` HTTP cache keys. | Upgrade `@angular/common` (`20.3.25+`, `21.2.17+`, `22.0.1+`) or disable with `withNoHttpTransferCache()`. | **Partially** — Requires crafted colliding URL/parameter pairs and inspecting `<script id="ng-state">`. |
| **TransferState cache-key ambiguity** | `CVE-2026-68945` | `@angular/common` (`HttpTransferCache`) | Repeated query params serialized identically to comma-separated scalars. | Upgrade `@angular/common` (`20.3.27+`, `21.2.19+`, `22.0.2+`). | **Yes** — Sending ambiguous query shapes and inspecting `TransferState` JSON. |
| **SSRF via URL resolution** | `CVE-2025-62427` (`GHSA-q63q-pgmf-mxhr`, CWE-918) | `@angular/ssr` (19–21 pre-patch) | `createRequestUrl` treated `//` or `\\` paths as scheme-relative external URLs. | Upgrade `@angular/ssr` (`19.2.18+`, `20.3.6+`, `21.0.0-next.8+`). | **Yes** — Sending `//attacker.example` paths to SSR endpoint against a local mock receiver. |
| **Host / `X-Forwarded-*` trust & cache poisoning** | `CVE-2026-27739`, `CVE-2026-44437` | `@angular/ssr` (pre-patch) | Unvalidated `Host`, `X-Forwarded-Host`, `X-Forwarded-Prefix` headers used in URL/redirect construction. | Upgrade `@angular/ssr`; configure `allowedHosts` and `trustProxyHeaders` explicitly; validate headers in `server.ts`. | **Yes** — Sending spoofed `Host` / `X-Forwarded-*` headers and inspecting rendered links, `Location`, and `Vary` headers. |
| **Credentialed HTTP response caching** | Reverse proxy / CDN / SSR cache misconfiguration | Any SSR app with HTML/HTTP caching | Caching responses containing `Set-Cookie` or `Authorization`-dependent bodies without `Cache-Control: private, no-store` or `Vary`. | Enforce `private, no-store` on authenticated routes; validate `Vary` headers. | **Yes** — Request A (authenticated) followed by Request B (anonymous/other user) checking for leaked HTML/headers. |

> **Important:** Automated testing can *only* detect these issues when executed against a running SSR handler/server with controlled canary inputs, concurrent request dispatch, and explicit response/TransferState assertions. No tool can claim zero-config detection of arbitrary vulnerabilities without developer-defined routes or canary markers.

---

## 7. Feature Comparison Matrix

Legend: **Supported** | **Partially supported** | **Not found in inspected sources** | **Not investigated**

| Feature | `@angular/ssr` | `@neuralangular/angular-ssr` | `ngcompass` | `angular-eslint` | `playwright` | `vitest` | `supertest` | `artillery` |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Angular SSR testing** | Partially supported | Partially supported | Not found in inspected sources | Not found in inspected sources | Partially supported | Partially supported | Not found in inspected sources | Not found in inspected sources |
| **Request isolation (runtime)** | Supported | Supported | Not found in inspected sources | Not found in inspected sources | Not found in inspected sources | Not found in inspected sources | Not found in inspected sources | Not found in inspected sources |
| **Concurrent request simulation** | Not found in inspected sources | Not found in inspected sources | Not found in inspected sources | Not found in inspected sources | Partially supported | Partially supported | Partially supported | Supported |
| **Synthetic user sessions** | Not found in inspected sources | Not found in inspected sources | Not found in inspected sources | Not found in inspected sources | Supported | Not found in inspected sources | Partially supported | Supported |
| **Cookie isolation** | Not found in inspected sources | Not found in inspected sources | Not found in inspected sources | Not found in inspected sources | Supported | Not found in inspected sources | Partially supported | Supported |
| **HTML response inspection** | Not found in inspected sources | Not found in inspected sources | Not found in inspected sources | Not found in inspected sources | Supported | Partially supported | Supported | Partially supported |
| **TransferState (`ng-state`) inspection** | Not found in inspected sources | Not found in inspected sources | Not found in inspected sources | Not found in inspected sources | Not found in inspected sources | Not found in inspected sources | Not found in inspected sources | Not found in inspected sources |
| **Cache variation testing** | Not found in inspected sources | Not found in inspected sources | Not found in inspected sources | Not found in inspected sources | Not found in inspected sources | Not found in inspected sources | Partially supported | Not found in inspected sources |
| **Automatic regression scenarios** | Not found in inspected sources | Not found in inspected sources | Not found in inspected sources | Not found in inspected sources | Not found in inspected sources | Not found in inspected sources | Not found in inspected sources | Not found in inspected sources |
| **Explainable isolation reports** | Not found in inspected sources | Not found in inspected sources | Not found in inspected sources | Not found in inspected sources | Not found in inspected sources | Not found in inspected sources | Not found in inspected sources | Not found in inspected sources |
| **CI integration** | Supported | Supported | Supported | Supported | Supported | Supported | Supported | Supported |

---

## 8. Differentiation Opportunities

1. **Automatic Cross-User SSR Regression Scenarios:**
   - *Alternatives:* Manual `Promise.all` tests in `vitest`/`node:test` or Playwright multi-context tests.
   - *Feasibility:* High — `packages/core` dispatches concurrent HTTP/handler requests for synthetic users (User A, User B, Anonymous) with unique canary tokens.
   - *Developer Inputs:* Target URL/handler + user session definitions (headers/cookies + expected canary markers).
   - *Value:* Eliminates boilerplate for concurrency interleaving and cross-user matrix assertions.
2. **Comparison of Rendered HTML Across Synthetic Users:**
   - *Alternatives:* Custom string assertions in `supertest`/`vitest`.
   - *Feasibility:* High — Strip volatile attributes (nonces, timestamps) and assert User A's canary markers never appear in User B's HTML.
3. **TransferState (`<script id="ng-state">`) Isolation Validation:**
   - *Alternatives:* None found in inspected Angular testing tools.
   - *Feasibility:* High — Parse Angular's serialized `ng-state` JSON script tag from SSR HTML and verify no cross-user keys, tokens, or unexpected `HttpTransferCache` entries leak across requests.
   - *Evidence of Differentiation:* Directly addresses `CVE-2026-54266` / `CVE-2026-68945` and app-level `TransferState` leaks.
4. **Cache Variation & Isolation Testing:**
   - *Alternatives:* Manual `curl`/Supertest header checks.
   - *Feasibility:* High — Verify `Cache-Control` (`private, no-store` on authenticated routes), `Vary` headers, and sequential authenticated-then-anonymous response isolation.
5. **Reproducible Concurrency Failures:**
   - *Alternatives:* `artillery`/`autocannon` (detect status/latency, not semantic cross-user leaks).
   - *Feasibility:* Medium-High — Deterministic burst scheduling with seedable request ordering and captured request/response pairs on failure.
6. **Explainable Diagnostic Reports:**
   - *Alternatives:* Generic test runner diffs.
   - *Feasibility:* High — Structured JSON + human-readable CLI/Markdown report identifying exact leaked canary, route, HTTP status, headers, and `TransferState` key path.

---

## 9. Technical Feasibility

- **Node.js 22 Compatibility:** Confirmed (`v22.22.3` present locally; native `fetch`, `node:test`, `AsyncLocalStorage`, and `undici` are built-in/first-class).
- **TypeScript Compatibility:** High; workspace can target strict ESM/CJS TypeScript without heavy runtime dependencies.
- **Angular 17–22 Compatibility:** `@angular/ssr` and `@angular/platform-server` evolved significantly across v17–v22 (e.g., `AngularAppEngine` in newer versions vs. `CommonEngine` in v17–v18). **Do not assume uniform internal APIs** — `packages/core` should test over standard HTTP (`Request`/`Response` or local server URL), while `packages/angular` should provide thin, version-tested adapters (e.g., `ng-state` parser and `AngularAppEngine` / `AngularNodeAppEngine` helpers).
- **Test-Runner Integration:** Can expose framework-agnostic async assertion helpers usable inside `vitest`, `jest`, `playwright`, and `node:test`.
- **Dependency Size & Zero-Cost Local Execution:** Minimal or zero runtime dependencies in `packages/core` using Node.js 22 built-ins (`fetch` / `node:http`).
- **Windows & CI/CD Compatibility:** Pure Node.js HTTP/HTML/JSON logic runs identically on Windows (verified `node v22.22.3`, `npm.cmd 10.9.8`) and Linux CI runners.

---

## 10. Risks & Limitations

1. **False Sense of Security:** Passing an isolation test suite proves isolation *only* for tested routes, concurrency levels, and canary markers — not universal security.
2. **Angular Version Drift:** Internal `@angular/ssr` signatures (`CommonEngine` vs `AngularAppEngine` vs `AngularNodeAppEngine`) differ across v17–v22; `packages/angular` must explicitly declare and test supported peerDependency ranges.
3. **PowerShell / Windows Tooling:** On this workspace, `npm.ps1` is blocked by PowerShell execution policy (`npm.cmd` works); scripts and docs should account for Windows environments.
4. **Research Gaps / Unverified Items:**
   - Exact internal `CommonEngine` vs `AngularAppEngine` signature matrix across every minor version of Angular 17–21 was not exhaustively compiled from source (only v22 `app-engine.ts` was directly inspected).
   - `express-http-context` and `nestjs-cls` monthly download counts returned `null` from `api.npmjs.org`.

---

## 11. Source Links

- npm Registry & Downloads API: `https://registry.npmjs.org/`, `https://api.npmjs.org/`
- GitHub Repositories:
  - [joshuacba08/neural-angular](https://github.com/joshuacba08/neural-angular)
  - [angular/angular](https://github.com/angular/angular)
  - [angular/angular-cli](https://github.com/angular/angular-cli)
  - [microsoft/playwright](https://github.com/microsoft/playwright)
  - [vitest-dev/vitest](https://github.com/vitest-dev/vitest)
  - [ladjs/supertest](https://github.com/ladjs/supertest)
  - [artilleryio/artillery](https://github.com/artilleryio/artillery)
  - [angular-eslint/angular-eslint](https://github.com/angular-eslint/angular-eslint)
  - [RoadmapDevelop/ngcompass](https://github.com/RoadmapDevelop/ngcompass)
- Angular Official Docs: [angular.dev](https://angular.dev) (SSR, Hydration, `TransferState`, `HttpTransferCache`, `REQUEST_CONTEXT`, `ServerRoute`)
- Security Advisories: `CVE-2025-59052` (`GHSA-68x2-mx4q-78m7`), `CVE-2025-62427` (`GHSA-q63q-pgmf-mxhr`), `CVE-2026-27739`, `CVE-2026-44437`, `CVE-2026-54266`, `CVE-2026-68945`.

---

## 12. Final Recommendation

**Decision: Conditional GO**

Proceed with designing `packages/core` (framework-independent concurrent SSR canary & HTTP/HTML/cache isolation engine) and `packages/angular` (Angular `ng-state` / `TransferState` parser + `@angular/ssr` adapter), **conditioned on**:
1. Keeping `packages/core` focused on HTTP/HTML/header/canary isolation testing rather than duplicating `vitest` or `artillery`.
2. Explicitly targeting and verifying a concrete Angular version range (e.g., Angular 19–22 `AngularAppEngine` / `AngularNodeAppEngine` first, with HTTP-level compatibility for older versions).
3. Grounding all assertions in deterministic, developer-configured canary markers and `ng-state` structural checks.
