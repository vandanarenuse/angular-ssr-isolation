# ADR-0001: Framework-Independent Core (`@vandanasrenuse/angular-ssr-isolation-core`)

- **Status:** Proposed (Ready for Final Approval)
- **Date:** 2026-12-28

## Context
SSR isolation testing requires HTTP-based SSR testing, synthetic user sessions, concurrent request scenarios, canary-based HTML comparison, `Cache-Control` and `Vary` validation, and redacted diagnostic reports. None of these primitives depend on Angular.

## Decision
Implement `@vandanasrenuse/angular-ssr-isolation-core` in `packages/core` with **zero Angular dependencies** and optional test-runner integrations, using Node.js built-ins (`fetch`, `node:crypto`).

## Alternatives Considered
1. **Single Angular-only package:** Couples HTTP concurrency and diffing to Angular peer dependencies.
2. **Framework-independent core + Angular plugin package (Chosen):** Clean separation of concerns and minimal dependencies.

## Trade-offs
- **Pros:** Zero Angular version coupling in core; fast local execution; reusable across Node SSR frameworks.
- **Cons:** Requires maintaining a clean `IsolationPlugin` contract between `core` and `angular`.
