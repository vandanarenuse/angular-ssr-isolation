# Architecture Overview

> **Status:** Task 9 Complete — `@vandanasrenuse/angular-ssr-isolation-core`, `@vandanasrenuse/angular-ssr-isolation-angular`, and `apps/demo-angular` (Angular 22 SSR) are built and verified end-to-end.

## 1. Architecture Diagram

```text
+-----------------------------------------------------------------------+
|                Developer Test Suites (Optional Integrations)          |
|         Vitest (1st)   |   node:test (2nd)   |   Playwright (Later)   |
+-----------------------------------------------------------------------+
                 |                                      |
                 v                                      v
+-----------------------------------+    +------------------------------+
|  @vandanasrenuse/angular-ssr-isolation-angular   |    |  apps/demo-angular           |
|  (packages/angular)               |    |  (Demo SSR app + examples/)  |
|  - extractTransferState(html)     |    +------------------------------+
|  - angularTransferState() plugin  |                   |
|  - Cross-user ng-state validation |                   v
|  - Angular 19-22 adapters (TBD)   |    +------------------------------+
+-----------------------------------+    |  Target Angular SSR Server / |
                 |                       |  HTTP Endpoint               |
                 v                       +------------------------------+
+-----------------------------------+                   ^
|  @vandanasrenuse/angular-ssr-isolation-core      |                   |
|  (packages/core)                  |-------------------+
|  - Zero Angular dependencies      |  Concurrent HTTP (fetch) requests
|  - createIsolationSuite           |  with synthetic user sessions
|  - createCanary                   |
|  - Concurrent request scenarios   |
|  - HTML canary comparison         |
|  - Cache-Control & Vary checks    |
|  - Redacted diagnostic reports    |
+-----------------------------------+
```

---

## 2. Package Responsibility Matrix (MVP: Two Packages Only)

No CLI or meta-package (`angular-ssr-isolation`) will be created in the initial MVP.

| Responsibility | `@vandanasrenuse/angular-ssr-isolation-core` | `@vandanasrenuse/angular-ssr-isolation-angular` | Out of Scope (Reuse Existing) |
| :--- | :---: | :---: | :--- |
| HTTP-based SSR scenario management | **Owns** | Reuses core | — |
| Synthetic user sessions & cookie isolation | **Owns** | Reuses core | — |
| Concurrent HTTP request execution | **Owns** | Reuses core | — |
| Canary token generation (`createCanary`) & HTML comparison | **Owns** | Reuses core | — |
| `Cache-Control` & `Vary` validation + shared-response checks | **Owns** | Reuses core | — |
| Redacted structured diagnostic reports | **Owns** | Enriches with Angular context | — |
| `extractTransferState(html)` (`<script id="ng-state">`) | — | **Owns** | — |
| `angularTransferState()` cross-user canary & key checks | — | **Owns** | — |
| Optional Angular 19–22 in-process adapter (post-verification) | — | **Owns** | — |
| Test runner execution (`describe`, `it`, assertions) | — | — | Vitest / `node:test` / Playwright |

---

## 3. TransferState Validation Scope & Limitations

### What Can Be Detected (`@vandanasrenuse/angular-ssr-isolation-angular`)
1. **Known synthetic canary leakage:** User A's synthetic canary token appearing inside User B's serialized `<script id="ng-state">` JSON.
2. **Unexpected user-specific values:** Developer-registered private markers appearing in another user's or anonymous user's `TransferState`.
3. **Unexpected shared state:** Keys marked as user-scoped returning identical serialized values across distinct synthetic users or anonymous follow-up requests.
4. **Missing or duplicated expected keys:** Structural assertions verifying expected keys are present/absent per user role.

### Explicit Limitations
- Cannot automatically distinguish public vs. private `TransferState` data unless the developer registers canary markers or key expectations.
- Cannot inspect unserialized in-memory DI singletons that never reach HTML, HTTP headers, or `<script id="ng-state">`.

---

## 4. Cache Validation Scope & Limitations

Cache validation is strictly separated into four distinct layers:

1. **Shared-Response Detection:** Dispatching an authenticated request (User A) followed by User B / anonymous requests and checking if User A's canary or response body is returned.
2. **Cache-Header Validation:** Inspecting `Cache-Control` (e.g., flagging missing `private` / `no-store` on authenticated routes, or unsafe `public` / `s-maxage` directives) and `Vary` headers (e.g., `Cookie`, `Authorization`).
3. **Cache-Variation Testing:** Sending requests with varying `Cookie`, `Authorization`, `Host`, or `X-Forwarded-Host` headers and verifying expected response/header variation.
4. **Actual Cache-Key Collision Proof:** **Out of scope without instrumentation.** The toolkit does **not** claim to prove or detect internal cache-key collisions unless the underlying cache layer is directly observed or instrumented.

---

## 5. Security Architecture

1. **Synthetic Credentials Only:** Never accept or log real user credentials, production tokens, or session IDs.
2. **Cookie Isolation:** Each synthetic user maintains an isolated cookie jar and header map.
3. **Canary Token Generation:** `createCanary()` generates high-entropy synthetic markers per run.
4. **Strict Redaction:** Diagnostic reports redact `Authorization`, `Cookie`, `Set-Cookie`, and raw secret values, emitting safe fingerprints and key paths only.
5. **Honest Security Boundaries:** Passing isolation tests proves isolation *only* for tested routes, concurrency levels, and canary markers.

---

## 6. Final MVP Scope

### `@vandanasrenuse/angular-ssr-isolation-core` (`packages/core`)
- `createIsolationSuite`
- `createCanary`
- Synthetic user sessions
- Concurrent HTTP requests
- HTML canary detection
- `Cache-Control` / `Vary` validation
- Redacted diagnostic reports

### `@vandanasrenuse/angular-ssr-isolation-angular` (`packages/angular`)
- `extractTransferState(html)`
- `angularTransferState()` plugin
- Cross-user `TransferState` canary validation

### Testing & Demo
- Vitest integration first; `node:test` compatibility; Playwright integration later.
- `apps/demo-angular` (synthetic data only) demonstrating normal SSR, concurrent multi-user requests, controlled leakage, `TransferState` inspection, cache variation, clean isolation, and explainable failure reports.
