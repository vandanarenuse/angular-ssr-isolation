# ADR-0004: Public API Design & MVP Package Naming

- **Status:** Proposed (Ready for Final Approval)
- **Date:** 2026-12-28

## Context
The initial MVP must stay small, strongly typed, and avoid premature CLI or meta-package maintenance.

## Decision
Publish two scoped packages for the initial MVP:
- `@vandanasrenuse/angular-ssr-isolation-core` (`createIsolationSuite`, `createCanary`, synthetic user sessions, concurrent HTTP requests, HTML canary detection, `Cache-Control`/`Vary` validation, redacted reports)
- `@vandanasrenuse/angular-ssr-isolation-angular` (`extractTransferState(html)`, `angularTransferState()`, cross-user `TransferState` canary validation)

Adopt the imperative fluent API (`createIsolationSuite(...)` + `suite.run(...)`) and defer any CLI/meta-package (`angular-ssr-isolation`) to post-MVP.

## Alternatives Considered
1. **Include CLI/meta-package in MVP:** Increases scope before core APIs are validated.
2. **Two-package programmatic MVP (Chosen):** Smallest useful release.

## Trade-offs
- **Pros:** Focused, strongly typed, faster to test and stabilize.
- **Cons:** Users invoke tests via Vitest or `node:test` rather than `npx angular-ssr-isolation test` in MVP.
