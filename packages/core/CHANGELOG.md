# Changelog — `@vandanasrenuse/angular-ssr-isolation-core`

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
