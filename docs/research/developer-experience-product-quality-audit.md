# Developer Experience & Product Quality Audit — Angular SSR Isolation

> **Audit Date:** 2026-12-28
> **Scope:** Investigation and documentation only. No source code, package versions, dependencies, or existing READMEs were modified.
> **Repository:** https://github.com/vandanarenuse/angular-ssr-isolation (Branch `main`, HEAD `335df36`, Tags `v0.1.0`, `v0.1.1`, `v0.1.2`)
> **Verified Baseline:** Node.js `v22.22.3`, Angular `22.3.x`, TypeScript `6.0.2`, Vitest `5.1.2`.

---

## 1. Executive Summary

**Angular SSR Isolation** is a well-structured, clean-room two-package TypeScript toolkit (`@vandanasrenuse/angular-ssr-isolation-core` and `@vandanasrenuse/angular-ssr-isolation-angular`) backed by 28 passing Vitest unit/negative tests (98.83% statement / 92.51% branch coverage), 9 passing Angular 22 SSR E2E tests, 13 preserved POC tests, 2 runnable examples, and a green `ubuntu-latest` GitHub Actions pipeline.

**Key Audit Conclusions:**
1. **Strengths:** Clean separation between framework-independent Core (zero runtime dependencies) and `parse5`-based Angular `TransferState` inspection; strong SHA-256 secret redaction; solid error/timeout/plugin isolation; clear READMEs and 6 developer guides.
2. **Critical / High Gaps Discovered:**
   - **False-Negative Status Code Blindness (`High`):** `runner.ts` / `evaluator.ts` ignores HTTP status codes (`404`, `500`, `302` with `redirect: 'manual'`), allowing a broken or redirected route to report `passed: true` if no canary appears in the error/redirect body.
   - **npm Registry Version Skew (`High`):** `@vandanasrenuse/angular-ssr-isolation-core@0.1.2` is live on npm, whereas `@vandanasrenuse/angular-ssr-isolation-angular@0.1.2` returns `E404` (only `0.1.1` is published).
   - **Missing `formatIsolationReport()` & Remediation Guidance (`High`):** `IsolationReport` is raw JSON; developers lack a built-in human-readable summary or actionable remediation hints per finding code.
   - **Root `README.md` Version Drift & Missing `CONTRIBUTING.md` (`Medium`):** Root `README.md` still states `0.1.1` while packages are `0.1.2`, and there is no `CONTRIBUTING.md` for contributors.

---

## 2. Repository & Architecture Assessment

- **Monorepo Layout:** `packages/core` (zero runtime deps), `packages/angular` (`@vandanasrenuse/angular-ssr-isolation-core` + `parse5`), `apps/demo-angular` (Angular 22 SSR), `examples/` (`basic-ssr`, `multi-user-isolation`), `docs/` (`architecture/`, `decisions/`, `guides/`, `qa/`, `releases/`, `research/`), `.github/workflows/ci.yml`.
- **Two-Package Separation:** Confirmed clean. `packages/core/src/` has zero Angular imports (`node:crypto` only); `packages/angular/src/` integrates exclusively via Core's `IsolationPlugin` contract (`transformBodyForHtmlCheck` + `inspectResponse`).
- **Build & CI:** Strict TypeScript (`NodeNext`, `ES2023`, `declaration: true`). CI runs `npm ci`, `build`, `test`, `poc.test.ts`, `build:demo`, `test:e2e`, and both examples on `ubuntu-latest` (`22.22.3`).

---

## 3. Developer Experience Findings

### Group A: Angular SSR Developers
- **Positive:** Installing `@vandanasrenuse/angular-ssr-isolation-angular` automatically installs Core (`^0.1.2`) and `parse5` (`^8.1.1`) with zero Angular peer-dependency conflicts. `packages/angular/README.md` explains `ng-state` inspection, custom `appId`, and `angularTransferState()` clearly.
- **Friction Points:**
  - *Status-code blindness:* If `/profile` returns `404` or `302 -> /login`, `suite.run()` can return `passed: true` without warning that the intended SSR route never rendered.
  - *No built-in `AngularNodeAppEngine` / `AngularAppEngine` helper:* Developers using `handlerTarget()` must manually wrap `AngularAppEngine.handle(req)` nullable `Promise<Response | null>` returns.
  - *Raw JSON findings:* Failed runs require manual `JSON.stringify(report)` inspection instead of a clean formatted failure summary.

### Group B: Node.js SSR Developers
- **Positive:** Core can be used completely independently with zero dependencies (`httpTarget` and `handlerTarget`), with clear TypeScript types and strict `NodeNext` ESM exports.
- **Friction Points:**
  - *GET-only targets:* `executeTargetRequest` hardcodes `method: 'GET'`, preventing isolation tests on `POST` SSR actions/endpoints.
  - *No built-in `expectIsolationPass` / reporter helper:* Developers write boilerplate `expect(report.passed).toBe(true); expect(report.findings).toEqual([]);` in every test.

### Group C: Library Contributors
- **Positive:** Small, single-purpose modules (`canary.ts`, `redact.ts`, `cache-validator.ts`, `targets.ts`, `evaluator.ts`, `runner.ts`), 98.83% statement / 92.51% branch coverage, and fast local Vitest execution (`~1 s`).
- **Friction Points:**
  - *Missing `CONTRIBUTING.md`:* No single contributor guide explaining branch/commit conventions, local `npm.cmd` PowerShell notes, or release tagging steps.
  - *Version sync overhead:* Root `README.md` (`0.1.1`) drifted from `packages/*/package.json` (`0.1.2`).

---

## 4. npm Package Presentation Assessment

- **Package Descriptions & Keywords:** Both packages have accurate descriptions and 10 targeted npm keywords (`ssr-testing`, `transferstate`, `isolation-testing`, etc.).
- **READMEs & Cross-Links:** Both `packages/core/README.md` (12.7 kB) and `packages/angular/README.md` (10.6 kB) clearly explain the two-package relationship, link to each other, and include MIT license (`Copyright (c) 2026 Bluebenz Digitization`), `engines.node: ">=22.12.0"`, ESM `exports`, and `.d.ts` declarations.
- **Confirmed Registry Issue:** As of 2026-12-28, `@vandanasrenuse/angular-ssr-isolation-core@0.1.2` is published on npm, while `@vandanasrenuse/angular-ssr-isolation-angular@0.1.2` returns `E404` (only `0.1.1` exists on npm).

---

## 5. Technical Feature Assessment

| Area | Implemented Functionality | Coverage | Known Limitations & Improvements |
| :--- | :--- | :--- | :--- |
| **1. Cross-user leak detection** | `HTML_CANARY_LEAK`, `ANONYMOUS_SHARED_RESPONSE_LEAK` | High (100% Core stmts) | Ignores HTTP error/redirect statuses (`4xx`/`5xx`/`3xx`) — add optional `expectedStatus` check. |
| **2. Canary generation** | `createCanary(label)` (`node:crypto` `randomBytes(12)`, 48-char label cap) | 100% | None significant. |
| **3. Concurrent isolation** | Batch `Promise.all` across `concurrency` & `rounds`; `RangeError` on `NaN`/`<1` | 90.9% branch | No per-request timing/duration metrics (`durationMs`). |
| **4. HTTP target** | `httpTarget()` with `fetch`, `AbortSignal.timeout`, `redirect` | 87.5% branch | `GET`-only; no custom `method`/`body` support. |
| **5. Handler target** | `handlerTarget()` for in-process `Request -> Response` | 100% | Requires manual wrapper for nullable `AngularAppEngine.handle()` (`Response \| null`). |
| **6. TransferState inspection** | `parse5`-based `extractTransferState`, `angularTransferState`, `stripTransferStateScripts`, `appIds`/`scriptIds` | 96.62% stmts / 90.9% branch | Checks canary strings & malformed scripts only; `userScopedKeys` / `expectedKeys` not yet implemented. |
| **7. Cache validation** | `Cache-Control` (`private`/`no-store` vs `public`/`s-maxage`), case-insensitive `Vary`, `verifyAnonymousFollowUp` | 100% | Does not check `Set-Cookie` + public `Cache-Control` or `Host`/`X-Forwarded-*` variation probes. |
| **8. Secret redaction** | `redactSecret` (8-char SHA-256), `redactHeaders`, `redactText`, `sanitizeRouteForReport` | 100% | Solid; zero raw secret characters exposed. |
| **9. Error handling** | `HTTP_REQUEST_ERROR`, `PLUGIN_ERROR` (`try/catch` + `Array.isArray`), empty/duplicate user validation | >90% | Solid. |
| **10. Scalability** | Tested up to 50 concurrent users (100 reqs) in Vitest & 10 users on Angular 22 SSR | Verified | No built-in ceiling/warning for extreme concurrency values. |

---

## 6. Security Findings

- **Redaction & Diagnostic Safety:** Strong. `redactSecret` uses SHA-256 prefixes; `Authorization`, `Cookie`, `Set-Cookie`, and `X-Api-Key` are redacted; URL query strings and `#fragments` are stripped.
- **False-Negative Risk (Important):** Because `runner.ts` does not flag unexpected `4xx`/`5xx`/`302` statuses, a misconfigured test hitting a `404` or `302` login redirect can falsely report `passed: true`.
- **Boundary Clarification:** Preserved in all docs—this toolkit is a diagnostic testing aid using synthetic data; it does **not** enforce or replace backend authentication/authorization, and passing tests do not guarantee universal SSR security.

---

## 7. Compatibility Assessment

| Target | Verified Status | Evidence / Notes |
| :--- | :--- | :--- |
| **Node.js `22.22.3`** | **Verified** | Local Windows + GitHub Actions `ubuntu-latest`. |
| **Node.js `24.x`** | **Unverified (Compatible by engines)** | Declared supported by `@angular/core@22` (`^24.15.0`), `vitest@5.1.2` (`^24.0.0`), and `parse5@8.1.1`. Feasible to add to CI matrix. |
| **Node.js `20.19+`** | **Unsupported for full workspace** | `vitest@5.1.2` (`^22.12.0`) and `@angular/core@22` (`^22.22.3`) require Node 22+. |
| **Angular `22.3.x`** | **Verified** | E2E tested in `apps/demo-angular` (`RenderMode.Server`, `AngularNodeAppEngine`). |
| **Angular `19`–`21`** | **Unverified** | Uses `AngularAppEngine` / `REQUEST_CONTEXT`; HTTP & `ng-state` inspection expected to work once tested in CI. |
| **Angular `17`–`18`** | **Unverified** | Uses legacy `CommonEngine` (deprecated in v22); HTTP-level testing only. |
| **TypeScript `6.0.2`** | **Verified** | Strict `NodeNext` ESM compilation verified locally and in external tarball tests. |

**Recommended CI Matrix:** Add `node-version: ['22.22.3', '24.x']` on `ubuntu-latest` (and optionally `windows-latest` for Core/Angular unit tests).

---

## 8. Existing Alternatives Comparison

(Grounded in `docs/research/library-comparison.md` and `registry.npmjs.org` inspections):
- **`@angular/ssr` / `@angular/platform-server`:** Runtime rendering & framework security fixes (`allowedHosts`, `trustProxyHeaders`, `REQUEST_CONTEXT`), not a multi-user isolation test runner.
- **`@neuralangular/angular-ssr` (`0.3.0`):** Runtime cache-control/domain helpers (`neuralCache`, `defineNeuralRequestDomains`), not a test harness.
- **`ngcompass` (`0.3.0`) / `angular-eslint` (`22.9.0`):** Static AST/template analysis; cannot detect runtime concurrency leaks or live `TransferState` contamination.
- **`vitest` / `playwright` / `supertest` / `artillery`:** General-purpose test runners, browser automation, HTTP assertions, and load testers; none provide out-of-the-box Angular `<script id="ng-state">` cross-user canary diffing or redacted SSR isolation diagnostics.
- **Confirmed Differentiator:** Automated concurrent synthetic-user canary orchestration + `parse5` `<script id="ng-state">` inspection without duplicate HTML findings + SHA-256 redacted diagnostics.

---

## 9. Advanced Feature Investigation

| Feature | Value | Complexity | Effort | Deps | Compatibility Risk | Target Release |
| :--- | :---: | :---: | :---: | :---: | :--- | :---: |
| **A. Explainable Reports (`formatIsolationReport` + remediation hints)** | High | Low | 0.5–1d | None | None | **`0.2.0`** |
| **B. SSR Cache Leakage (`Set-Cookie` + public cache, `Host`/`X-Forwarded-*` probes)** | High | Medium | 1–2d | None | Low (opt-in probes) | **`0.2.0`** |
| **C. Permission & User Simulation (role/tier matrices + `expectedStatus`)** | High | Low-Med | 1d | None | None | **`0.2.0`** |
| **D. Regression Testing Integration (Vitest matcher / CLI reporter helper)** | Medium | Low | 0.5–1d | Optional peer | Low | **`0.2.0`** |
| **E. Better Diagnostics (`durationMs`, `userScopedKeys` in `TransferState`)** | High | Medium | 1–2d | None | Low | **`0.2.0`** |
| **F. Performance / Overhead Benchmarking** | Low | Medium | 2d | None | May overlap `artillery`/`autocannon` | **Later (`0.3.0+`)** |

---

## 10. Prioritized Improvement Roadmap

- **Critical:** None (no unredacted secret leaks or runtime crashes found).
- **High:**
  1. Publish `@vandanasrenuse/angular-ssr-isolation-angular@0.1.2` to resolve npm version skew with Core `0.1.2`.
  2. Add HTTP status validation (`expectedStatus` / unexpected `4xx`/`5xx`/`3xx` detection) in `runner.ts` to eliminate silent false-negatives.
  3. Add `formatIsolationReport(report)` and actionable remediation hints per finding code.
  4. Implement `userScopedKeys` / `expectedKeys` checks in `angularTransferState()`.
- **Medium:**
  5. Add `Set-Cookie` + `Cache-Control: public` detection and opt-in `Host`/`X-Forwarded-Host` variation probes.
  6. Add `durationMs` timing to `IsolationReport` and `createAngularHandlerTarget()` helper for nullable `AngularAppEngine.handle()`.
  7. Add `Node.js 24.x` to `.github/workflows/ci.yml` and sync root `README.md` version.
- **Low:**
  8. Add `CONTRIBUTING.md` and optional Vitest custom matcher helper (`expectIsolationPass`).

---

## 11. Recommended `0.2.0` Scope & Deferred Improvements

- **Recommended `0.2.0` Scope:** Items 2–7 above (HTTP status validation, `formatIsolationReport()` + remediation hints, `userScopedKeys`/`expectedKeys` in `TransferState`, `Set-Cookie` + `Host`/`X-Forwarded-*` cache probes, `durationMs`, and `Node.js 24.x` CI matrix).
- **Deferred (`0.3.0+`):** Playwright post-hydration integration, `POST`/mutation SSR testing, Angular 19–21 CI matrix, and performance benchmarking.

---

## 12. Testing & Acceptance Criteria for `0.2.0`

1. All existing 28 Vitest + 9 Angular 22 E2E + 13 POC tests continue to pass.
2. Statement and branch coverage remain `>= 90%` across `packages/core/src/` and `packages/angular/src/`.
3. Regression tests verify `404`/`500`/`302` responses are flagged when `expectedStatus` is configured, `userScopedKeys` detects identical shared state across distinct users, and `formatIsolationReport()` never leaks raw secrets.
4. `ubuntu-latest` CI passes on both Node.js `22.22.3` and `24.x`.
