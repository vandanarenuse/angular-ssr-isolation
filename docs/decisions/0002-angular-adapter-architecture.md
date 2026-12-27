# ADR-0002: Angular Adapter Architecture (`@vandanasrenuse/angular-ssr-isolation-angular`)

- **Status:** Proposed (Ready for Final Approval)
- **Date:** 2026-12-28

## Context
Angular SSR exposes `<script id="ng-state">` (`TransferState`), `HttpTransferCache`, and `AngularAppEngine` / `AngularNodeAppEngine`. We must avoid duplicating core HTTP/HTML logic and avoid promising unverified in-process internals.

## Decision
Implement `@vandanasrenuse/angular-ssr-isolation-angular` in `packages/angular` as an Angular-specific plugin/adapter package for `packages/core`, scoped for MVP to:
- `extractTransferState(html)`
- `angularTransferState()` plugin (known synthetic canary leakage, unexpected user-specific values, unexpected shared state, missing/duplicated expected keys)
- Optional Angular 19–22 in-process helpers only after API verification.

## Alternatives Considered
1. **Wrap Angular internal DI/Zone/Signal internals directly:** Brittle across Angular major versions.
2. **HTML `ng-state` inspection + verified Web `Request`/`Response` adapters (Chosen):** Resilient across versions and grounded in observable SSR outputs.

## Trade-offs
- **Pros:** Works across Angular 17–22 for `ng-state` HTML inspection; clearly states limitations (cannot detect unserialized in-memory DI singletons or prove internal cache-key collisions without cache instrumentation).
- **Cons:** In-process adapters require per-version API verification before release.
