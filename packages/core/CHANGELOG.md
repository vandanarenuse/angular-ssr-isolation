# Changelog — `@vandanasrenuse/angular-ssr-isolation-core`

## 0.2.0 – HTTP Status Validation & Explainable Reports

### Added

- **HTTP Expected-Status Validation (`expectedStatus`):** `suite.run()` now validates HTTP response status codes against `expectedStatus` (default `200`, supporting a single integer or `readonly number[]` in `100–599`), emitting structured `UNEXPECTED_HTTP_STATUS` findings for unexpected `3xx`/`4xx`/`5xx` or mismatched status codes. Anonymous follow-up requests (`verifyAnonymousFollowUp`) intentionally skip `expectedStatus` so legitimate `401`/`403`/`302` responses do not cause false failures.
- **Explainable Diagnostic Reports (`formatIsolationReport`):** Added a pure, deterministic, dependency-free formatter that converts `IsolationReport` into a human-readable summary with titles, explanations, severities, safe diagnostic details, and actionable remediation guidance for all built-in and Angular finding codes (plus a safe fallback for unknown codes).
- **Sensitive-Data Redaction in Reports:** `formatIsolationReport()` redacts sensitive detail keys, nested objects, inline `Bearer` tokens, `sid=` cookies, and `iso_canary_...` markers without mutating the input report.
- **Tests & Documentation:** Added unit/regression tests (`status-validation.test.ts`, `reporter.test.ts`) and updated `README.md` and `docs/guides/core-api.md`.

## 0.1.2 – Documentation & npm Presentation Release

### Documentation

- Added comprehensive `README.md` with installation instructions, Quick Start, full API reference, testing workflow, security considerations, compatibility matrix, and FAQ.

## 0.1.1 – Personal npm Scope Migration

### Changed

- Migrated package name from `@angular-ssr-isolation/core` to `@vandanasrenuse/angular-ssr-isolation-core` (original `@angular-ssr-isolation/core@0.1.0` was not published to npm).

## 0.1.0 – Initial Release

### Added

- **Concurrent Synthetic-User SSR Isolation Testing (`createIsolationSuite`):** Dispatches concurrent batches of synthetic user requests across configurable `concurrency` and `rounds`, validating non-empty `users` and unique `user.id` values.
- **Execution Targets (`httpTarget`, `handlerTarget`):** Supports both real HTTP SSR endpoints (`fetch` with `AbortSignal.timeout` and configurable `redirect`: `'follow' | 'manual' | 'error'`) and in-process Web `Request -> Response` handlers.
- **Canary Generation & Leak Detection (`createCanary`, `collectOtherUserCanaries`):** Generates high-entropy synthetic markers via `node:crypto` (`randomBytes(12)`) and detects cross-user `HTML_CANARY_LEAK` and `ANONYMOUS_SHARED_RESPONSE_LEAK` violations.
- **Response & Cache-Header Evaluation (`evaluateResponse`, `evaluateAnonymousResponse`, `validateCacheHeaders`):** Checks `Cache-Control` (`private` / `no-store` vs `public` / `s-maxage`) and case-insensitive `Vary` headers, plus optional anonymous follow-up shared-response verification.
- **Redaction & Safe Diagnostic Reporting (`redactSecret`, `redactHeaders`, `redactText`, `sanitizeRouteForReport`):** Replaces secrets, canary values, and sensitive headers (`Authorization`, `Cookie`, `Set-Cookie`, `X-Api-Key`) with non-reversible 8-character SHA-256 fingerprints and strips query strings/fragments from reported routes.
- **Plugin Interface (`IsolationPlugin`):** Extensible `inspectResponse` and optional `transformBodyForHtmlCheck` hooks with safe `try/catch` isolation (`PLUGIN_ERROR`).

### Verified Environment

- **Node.js:** `>=22.12.0` (verified on `v22.22.3`, Windows and `ubuntu-latest`). Node.js `20.19+` and `24.x` are not verified.
