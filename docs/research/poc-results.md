# Core SSR Isolation Proof of Concept — Results

> **Date:** 2026-12-28
> **Environment:** Node.js `v22.22.3` (native TypeScript type-stripping), `npm.cmd 10.9.8`, Windows.
> **Dependencies:** Zero external npm dependencies (Node.js built-ins only: `node:http`, `node:crypto`, `node:test`, `node:assert/strict`, global `fetch`).

---

## 1. POC Architecture

All POC files live under `packages/core/poc/`:

- `types.ts` — Strongly typed interfaces (`SyntheticUser`, `IsolationSuiteOptions`, `IsolationFinding`, `IsolationReport`, `TransferStateParseResult`).
- `canary.ts` — `createCanary(label)` using `node:crypto` (`randomBytes(12)`).
- `redact.ts` — `redactSecret`, `redactHeaders`, `redactText` ensuring raw canaries, cookies, and authorization tokens never appear in diagnostic reports.
- `transfer-state.ts` — `extractTransferState(html)` parsing `<script id="ng-state">` JSON with explicit `ok` / `not_found` / `malformed` states.
- `cache-validator.ts` — `validateCacheHeaders()` checking `Cache-Control` (`private` / `no-store` vs `public` / `s-maxage`) and case-insensitive `Vary` headers.
- `runner.ts` — `createIsolationSuite()` executing concurrent `fetch` batches across synthetic users, detecting HTML and `TransferState` leaks, running optional anonymous follow-up checks, and emitting redacted `IsolationReport`s.
- `mock-ssr-server.ts` — Deterministic `node:http` mock SSR server supporting `isolated` and `leaking` modes.
- `demo.ts` — Side-by-side demonstration of isolated vs. deliberately leaking SSR behavior.
- `poc.test.ts` — 10 automated `node:test` cases.

---

## 2. Test Scenarios & Actual Results

Executed command:
```bash
node --test packages/core/poc/poc.test.ts
```

**Result:** **10/10 tests passed**, **0 failed**, **0 skipped** (`duration_ms: 657.3142`).

1. Canary generation produces unique high-entropy synthetic markers — **PASS**
2. Isolated mode: User A PASS, User B PASS, Overall PASS — **PASS**
3. Deliberate leakage mode: User A PASS, User B FAIL, Overall FAIL — **PASS**
4. Concurrent request execution dispatches all rounds across users (`10` total requests across `5` rounds) — **PASS**
5. TransferState canary detection flags leaks inside `<script id="ng-state">` — **PASS**
6. Missing or malformed TransferState is handled cleanly (`not_found` / `malformed`) — **PASS**
7. Cache-Control validation detects `public` / missing `private` directives — **PASS**
8. Vary validation detects missing expected headers (case-insensitive) — **PASS**
9. Sensitive-value redaction prevents raw secrets/canaries in reports — **PASS**
10. Regression: anonymous follow-up shared-response leak is detected — **PASS**

---

## 3. Demo Execution Evidence

Executed command:
```bash
node packages/core/poc/demo.ts
```

- **Scenario 1 (Isolated Mode):**
  - `user-a`: `PASS` (`2` requests, `0` findings)
  - `user-b`: `PASS` (`2` requests, `0` findings)
  - `anonymous` follow-up: `0` findings
  - Overall `passed: true`
- **Scenario 2 (Deliberately Leaking Mode):**
  - `user-a`: `PASS` (`2` requests, `0` findings)
  - `user-b`: `FAIL` (`2` requests, `4` findings: `TRANSFER_STATE_CANARY_LEAK` and `HTML_CANARY_LEAK` explaining `violatedUserBoundary: "user-a"`, `observedInUser: "user-b"`, with `leakedCanaryFingerprint: "[REDACTED:len=48,tail=96de]"`)
  - Overall `passed: false`

---

## 4. Technical Limitations

1. **POC Scope:** Tested against a deterministic `node:http` mock SSR server, not a live Angular SSR application yet.
2. **No Universal Security Guarantee:** Passing isolation checks verifies only the tested route, concurrency pattern, HTTP headers, and synthetic canary markers.
3. **Cache-Key Collision:** HTTP header and shared-response checks do not prove internal cache-key collision safety without instrumenting the underlying cache.
4. **Module Type Warning:** Node.js emitted `[MODULE_TYPELESS_PACKAGE_JSON]` because root `package.json` does not yet declare `"type": "module"` (expected during POC without modifying root config).

---

## 5. Lessons Learned & Next Phase Recommendation

- Node.js `v22.22.3` executes erasable TypeScript `.ts` files natively (`process.features.typescript === 'strip'`), enabling zero-dependency POC development and fast `node:test` execution.
- Separating `TRANSFER_STATE_CANARY_LEAK` from `HTML_CANARY_LEAK` gives developers clear, actionable diagnostics pinpointing whether a leak occurred in serialized hydration state or rendered markup.
---

## 6. Task 6 — Code Audit & Production Readiness Review

### Audit Fixes Applied
1. **Security (`redact.ts` & `runner.ts`):**
   - Replaced `tail=xxxx` in `redactSecret()` with a non-reversible 8-char SHA-256 hash prefix (`[REDACTED:len=...,sha256=...]`) so zero characters of short or long secrets are exposed.
   - Added `sanitizeRouteForReport()` to strip query strings and fragments from diagnostic `route` fields.
   - Applied `redactText()` to `fetch` error messages and malformed `ng-state` errors.
2. **Concurrency & Error Handling (`runner.ts` & `types.ts`):**
   - Added `AbortSignal.timeout(timeoutMs)` (default `5000 ms`) to all `fetch` calls and wrapped anonymous follow-up requests in `try/catch`.
3. **TransferState (`transfer-state.ts` & `runner.ts`):**
   - Updated `extractTransferState()` to detect duplicate `<script id="ng-state">` elements as `malformed`.
   - Added `stripTransferStateScripts()` before `HTML_CANARY_LEAK` inspection so `TransferState`-only leaks are not double-counted as HTML body leaks.

### Stability Verification
Executed `node --test packages/core/poc/poc.test.ts` **3 consecutive times**:
- **Run 1:** 13/13 passed, 0 failed (`715.95 ms`)
- **Run 2:** 13/13 passed, 0 failed (`611.57 ms`)
- **Run 3:** 13/13 passed, 0 failed (`602.07 ms`)

### Production Migration Recommendations
- **Reuse directly:** `canary.ts`, `redact.ts`, `cache-validator.ts`, `types.ts` (with `IsolationPlugin` added per `docs/architecture/public-api.md`).
- **Refactor:**
  - `runner.ts`: Extract `extractTransferState` / `stripTransferStateScripts` out of `packages/core` into `@angular-ssr-isolation/angular`'s `angularTransferState()` plugin via the `IsolationPlugin` interface so `packages/core` has zero Angular-specific `ng-state` logic.
  - `runner.ts`: Add `IsolationTarget` support for in-process `(req: Request) => Promise<Response> | Response` handlers alongside HTTP URLs.
- **Keep outside production:** `mock-ssr-server.ts`, `demo.ts`, and `poc.test.ts` (move/adapt tests into `tests/` or package test suites).
- **Build & Test Strategy:** TypeScript `tsc` (`module: "NodeNext"`, `declaration: true`, `strict: true`) with `"type": "module"` in package manifests, and **Vitest** as the primary test runner (keeping `node:test` compatibility for `@angular-ssr-isolation/core`).
- **Task 7 Migration Status:** Completed for `@angular-ssr-isolation/core` (`packages/core/src/` built to `dist/` with `tsc`; 7/7 Vitest tests passing in `packages/core/tests/core.test.ts`; original 13/13 `node:test` POC tests preserved and passing). `@angular-ssr-isolation/angular` remains a placeholder for Task 8.

