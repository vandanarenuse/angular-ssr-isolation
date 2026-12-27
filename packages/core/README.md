# `@vandanasrenuse/angular-ssr-isolation-core`

Framework-independent Node.js/TypeScript SSR isolation testing engine.

## Installation

```bash
npm install --save-dev @vandanasrenuse/angular-ssr-isolation-core
```

## Public API

- `createCanary(label)` — Generates high-entropy synthetic canary tokens (`node:crypto`).
- `createIsolationSuite(options)` — Runs concurrent SSR isolation checks against `httpTarget(...)` or `handlerTarget(...)`.
- `httpTarget(baseUrl, options?)` / `handlerTarget(handler, options?)` — Execution targets.
- `validateCacheHeaders(route, userId, headers, options)` — Validates `Cache-Control` and `Vary` headers.
- `redactSecret`, `redactHeaders`, `redactText`, `sanitizeRouteForReport` — SHA-256 redaction helpers.

## Security Notice

Passing isolation tests verifies only the tested routes, concurrency patterns, headers, and synthetic canary markers. It does not prove complete application security.
