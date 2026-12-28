# `@vandanasrenuse/angular-ssr-isolation-core`

Framework-independent Node.js / TypeScript Server-Side Rendering (SSR) isolation testing engine for detecting potential cross-user data leakage and unsafe response caching.

**Current version:** `0.2.0`  
**Repository:** https://github.com/vandanarenuse/angular-ssr-isolation

---

## Table of Contents

- [Why Use It?](#why-use-it)
- [Package Architecture](#package-architecture)
- [Installation](#installation)
- [Quick Start](#quick-start)
- [Main Capabilities](#main-capabilities)
- [API Reference](#api-reference)
- [Testing Workflow](#testing-workflow)
- [Security Considerations](#security-considerations)
- [Compatibility](#compatibility)
- [Examples & Documentation](#examples--documentation)
- [FAQ](#faq)
- [License](#license)

---

## Why Use It?

In Server-Side Rendering (SSR), a single Node.js process often serves concurrent requests from many users. If application code stores user-specific data in module-level variables, shared singletons, or misconfigured caches, one user's private HTML or state can accidentally appear in another user's rendered response.

`@vandanasrenuse/angular-ssr-isolation-core` helps you test for these failures by:

1. Creating **synthetic users** with isolated headers and cookies.
2. Assigning each user unique, high-entropy **canary markers** (`createCanary`).
3. Dispatching **concurrent requests** against your SSR server or request handler.
4. Checking whether any user's canary appears in another user's HTML or in an anonymous follow-up response, while redacting all sensitive values in diagnostic reports.

---

## Package Architecture

The project is split into two packages:

- **`@vandanasrenuse/angular-ssr-isolation-core`** *(this package)* — Framework-independent isolation engine (zero runtime dependencies). Owns synthetic user sessions, concurrent execution targets, HTML canary comparison, HTTP cache-header validation, plugin orchestration, and SHA-256 secret redaction.
- **`@vandanasrenuse/angular-ssr-isolation-angular`** — Angular-specific `IsolationPlugin` (`angularTransferState()`, `extractTransferState()`) for inspecting serialized `<script id="...-state">` (`TransferState`) payloads. Depends on `@vandanasrenuse/angular-ssr-isolation-core`.

If you are testing an Angular SSR application, install both packages so you can inspect both HTML markup and Angular `TransferState`.

---

## Installation

```bash
npm install --save-dev @vandanasrenuse/angular-ssr-isolation-core
```

For Angular SSR applications, also install the Angular adapter:

```bash
npm install --save-dev @vandanasrenuse/angular-ssr-isolation-angular
```

---

## Quick Start

The example below uses `createCanary`, `createIsolationSuite`, and `httpTarget` inside a standard test (e.g., Vitest or `node:test`):

```ts
import {
  createCanary,
  createIsolationSuite,
  formatIsolationReport,
  httpTarget,
} from '@vandanasrenuse/angular-ssr-isolation-core';

// 1. Generate unique synthetic canary markers (never use real user data)
const canaryA = createCanary('alice');
const canaryB = createCanary('bob');

// 2. Configure the isolation suite against a running local SSR server
const suite = createIsolationSuite({
  target: httpTarget('http://localhost:4000', { timeoutMs: 5000 }),
  concurrency: 4,
  rounds: 2,
});

// 3. Run concurrent checks for two synthetic users + cache validation
const report = await suite.run('/profile', {
  users: [
    {
      id: 'user-a',
      headers: { Authorization: 'Bearer synthetic-token-a' },
      canaries: [canaryA],
    },
    {
      id: 'user-b',
      headers: { Authorization: 'Bearer synthetic-token-b' },
      canaries: [canaryB],
    },
  ],
  cacheCheck: {
    expectPrivate: true,
    expectedVary: ['Cookie', 'Authorization'],
    verifyAnonymousFollowUp: true,
  },
});

if (!report.passed) {
  console.error(formatIsolationReport(report));
}
```

**What this checks:**
- Each user's `Authorization` header is sent only on that user's requests.
- `user-a`'s `canaryA` must never appear in `user-b`'s HTML response (and vice versa).
- Authenticated responses must include `private` or `no-store` in `Cache-Control` (without `public` or `s-maxage`), and `Vary` must include `Cookie` and `Authorization`.
- An unauthenticated follow-up request to `/profile` must not receive any user's canary.

---

## Main Capabilities

- **Isolation Suite (`createIsolationSuite`):** Executes `rounds * users.length` requests in concurrent batches (`concurrency`), validates non-empty/unique `users`, and returns a structured `IsolationReport`.
- **Synthetic Canary Generation (`createCanary`):** Uses `node:crypto` (`randomBytes(12)`) to produce unique markers (`iso_canary_<label>_<24-hex>`), capping labels at 48 characters.
- **HTTP Target Testing (`httpTarget`):** Dispatches real HTTP `GET` requests via `fetch` with `AbortSignal.timeout(timeoutMs)` (default `5000 ms`) and configurable `redirect` (`'follow' | 'manual' | 'error'`).
- **In-Process Handler Target Testing (`handlerTarget`):** Invokes `(request: Request) => Promise<Response> | Response` directly without opening a network port.
- **Cache-Header Validation (`validateCacheHeaders`):** Verifies `Cache-Control` directives (`private` / `no-store` vs `public` / `s-maxage`) and case-insensitive `Vary` header tokens.
- **Result Evaluation & Plugin Support (`evaluateResponse`, `IsolationPlugin`):** Validates expected HTTP status codes (`UNEXPECTED_HTTP_STATUS`, defaulting to `200`), runs custom or framework-specific plugins safely inside `try/catch` (`PLUGIN_ERROR` on exceptions or non-array returns), and supports `transformBodyForHtmlCheck` to avoid duplicate findings.
- **Safe Diagnostics & Redaction (`redactSecret`, `redactHeaders`, `redactText`, `sanitizeRouteForReport`):** Replaces secrets with an 8-character SHA-256 fingerprint (`[REDACTED:len=...,sha256=...]`) and strips query strings and `#fragments` from reported routes.

---

## API Reference

### `createCanary(label: string): string`
Generates a high-entropy synthetic canary marker using `node:crypto`. Non-string or empty labels fall back to `'marker'`.

### `httpTarget(baseUrl: string, options?: { timeoutMs?: number; redirect?: RequestRedirect }): HttpExecutionTarget`
Creates an HTTP execution target.
- `baseUrl`: Target origin (e.g., `'http://localhost:4000'`). Trailing slashes are trimmed.
- `options.timeoutMs`: Request timeout in milliseconds (default `5000`, minimum clamped to `100`).
- `options.redirect`: Fetch redirect mode (`'follow'`, `'manual'`, or `'error'`; default `'follow'`).

### `handlerTarget(handler: RequestHandler, options?: { baseUrl?: string }): HandlerExecutionTarget`
Creates an in-process target wrapping `(request: Request) => Promise<Response> | Response`.
- `options.baseUrl`: Synthetic origin used to construct `Request` URLs (default `'http://localhost'`).

### `createIsolationSuite(options: IsolationSuiteOptions): IsolationSuite`
Creates a reusable isolation test suite.
- `options.target`: `ExecutionTarget | string` (a string is normalized to `httpTarget(target)`).
- `options.concurrency`: Finite integer `>= 1` (default `4`). Throws `RangeError` if invalid.
- `options.rounds`: Finite integer `>= 1` (default `3`). Throws `RangeError` if invalid.
- `options.plugins`: Optional `IsolationPlugin[]`.

Returns `{ run(route: string, scenario: RunScenarioOptions): Promise<IsolationReport> }`.

`RunScenarioOptions` supports:
- `users`: `SyntheticUser[]` (at least one user with a unique non-empty `id`).
- `expectedStatus`: `number | readonly number[]` (defaults to `200`). Any response status outside this list emits `UNEXPECTED_HTTP_STATUS` (`severity: 'error'`). Use `redirect: 'manual'` on `httpTarget` if you want to assert on `3xx` redirects such as `expectedStatus: 302` instead of following them.
- `cacheCheck`: Optional `CacheValidationOptions`.

### `validateCacheHeaders(route: string, userId: string, headers: Headers, options: CacheValidationOptions): IsolationFinding[]`
Validates HTTP `Cache-Control` and `Vary` response headers.
- `options.expectPrivate`: Requires `private` or `no-store`, and flags `public` or `s-maxage`.
- `options.expectedVary`: Case-insensitive list of required `Vary` header names.
- `options.verifyAnonymousFollowUp`: Used by `suite.run()` to send an unauthenticated follow-up request.

### Redaction, Formatting & Evaluation Helpers
- `formatIsolationReport(report: IsolationReport): string` — Formats an `IsolationReport` into a deterministic, redacted, human-readable diagnostic summary with remediation guidance for all supported finding codes (`HTML_CANARY_LEAK`, `TRANSFER_STATE_CANARY_LEAK`, `TRANSFER_STATE_MALFORMED`, `CACHE_CONTROL_UNSAFE`, `VARY_HEADER_MISSING`, `ANONYMOUS_SHARED_RESPONSE_LEAK`, `UNEXPECTED_HTTP_STATUS`, `HTTP_REQUEST_ERROR`, `PLUGIN_ERROR`) and a safe fallback for unknown codes. Does not log to the console or mutate `report`.
- `redactSecret(value: string): string` — Returns `[REDACTED:len=<n>,sha256=<8-hex>]` (or `'[REDACTED:empty]'`).
- `redactHeaders(headers: Record<string, string>): Record<string, string>` — Redacts `authorization`, `cookie`, `set-cookie`, and `x-api-key`.
- `redactText(text: string, secrets: readonly string[]): string` — Replaces secret occurrences in text with `redactSecret()`.
- `sanitizeRouteForReport(routeOrUrl: string): string` — Strips `?query` and `#fragment` from a route string.
- `evaluateResponse(context, plugins, cacheCheck?)`, `evaluateAnonymousResponse(safeRoute, anonBody, users)`, `collectOtherUserCanaries(currentUser, allUsers)` — Lower-level evaluation primitives.

### Key Types
- `SyntheticUser`: `{ id: string; headers?: Record<string, string>; cookies?: Record<string, string>; canaries: string[] }`
- `IsolationPlugin`: `{ name: string; transformBodyForHtmlCheck?(body: string): string; inspectResponse(context: ResponseInspectionContext): IsolationFinding[] }`
- `IsolationFindingCode`: `'HTML_CANARY_LEAK' | 'CACHE_CONTROL_UNSAFE' | 'VARY_HEADER_MISSING' | 'ANONYMOUS_SHARED_RESPONSE_LEAK' | 'UNEXPECTED_HTTP_STATUS' | 'HTTP_REQUEST_ERROR' | 'PLUGIN_ERROR' | (string & {})`
- `IsolationReport`: `{ passed: boolean; route: string; totalRequests: number; userResults: UserExecutionSummary[]; findings: IsolationFinding[]; disclaimer: string }`

---

## Testing Workflow

1. **Define synthetic users:** Give each `SyntheticUser` a unique `id`, synthetic `headers` or `cookies`, and one or more `canaries` from `createCanary()`.
2. **Run concurrent checks:** Call `suite.run(route, { users, cacheCheck })` inside Vitest, `node:test`, or a standalone script.
3. **Inspect `IsolationReport`:**
   - Check `report.passed` and `report.userResults` (`PASS` / `FAIL` per user).
   - Inspect `report.findings` for `code`, `violatedUserBoundary`, `observedInUser`, and redacted `details`.

---

## Security Considerations

- **Testing tool only:** This package is a diagnostic testing tool, **not** an authentication or authorization system.
- **Backend authorization:** Backend APIs and services must independently enforce authentication and authorization.
- **Limited test scope:** Tests cover only the configured routes, synthetic users, scenarios, and concurrency levels. Passing tests **do not** prove universal SSR security.
- **No internal cache-key collision proof:** `validateCacheHeaders` checks observable HTTP `Cache-Control` / `Vary` headers and anonymous follow-up responses; it does not instrument internal cache implementations.
- **Synthetic data only:** Never pass real user passwords, production tokens, or PII. Diagnostics redact secrets using SHA-256 fingerprints and strip URL query/fragment parameters.

---

## Compatibility

- **Node.js:** `>=22.12.0` (verified on `v22.22.3` on Windows and Ubuntu `ubuntu-latest`). Node.js `20.19+` and `24.x` are not verified.
- **TypeScript:** Verified with TypeScript `6.0.2` using strict mode and `NodeNext` ESM resolution (`"type": "module"`).
- **Test Runners:** Compatible with Vitest (`5.x`) and Node.js built-in `node:test`.

---

## Examples & Documentation

- [Basic SSR Example](https://github.com/vandanarenuse/angular-ssr-isolation/tree/main/examples/basic-ssr)
- [Multi-User Isolation Example](https://github.com/vandanarenuse/angular-ssr-isolation/tree/main/examples/multi-user-isolation)
- [Getting Started Guide](https://github.com/vandanarenuse/angular-ssr-isolation/blob/main/docs/guides/getting-started.md)
- [Core API Guide](https://github.com/vandanarenuse/angular-ssr-isolation/blob/main/docs/guides/core-api.md)
- [Security & Limitations](https://github.com/vandanarenuse/angular-ssr-isolation/blob/main/docs/guides/security-and-limitations.md)
- [Changelog](https://github.com/vandanarenuse/angular-ssr-isolation/blob/main/packages/core/CHANGELOG.md)

---

## FAQ

**Does this package depend on Angular?**  
No. `@vandanasrenuse/angular-ssr-isolation-core` has zero runtime dependencies and works with any Node.js HTTP SSR server or Web `Request -> Response` handler.

**Does passing an isolation test guarantee my app has no SSR leaks?**  
No. It verifies only that the synthetic canary markers you configured did not leak across the tested route under the tested concurrency and header settings.

**Why are canary values redacted in findings?**  
To prevent test logs or CI artifacts from exposing sensitive tokens or secrets if a developer accidentally passes sensitive strings.

---

## License

MIT License — Copyright (c) 2026 Bluebenz Digitization. See [LICENSE](https://github.com/vandanarenuse/angular-ssr-isolation/blob/main/packages/core/LICENSE).
