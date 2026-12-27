# ADR-0005: Node.js & Angular Compatibility Strategy

- **Status:** Proposed (Ready for Final Approval)
- **Date:** 2026-12-28

## Context
- **Node.js:** Node.js `22.12+` (`v22.22.3` locally) has stable global `fetch` and `node:test`, and is required by Vitest `5.1.2` (`^22.12.0`). Node.js `20.19+` has stable `node:test` and `node:crypto`, and global `fetch` (marked experimental in v20, stabilized in v21.0.0), and is supported by Angular 19–21, but is not yet verified in this workspace.
- **Angular:** Angular 17–18 use `CommonEngine` (deprecated in v22); Angular 19–22 use `AngularAppEngine` / `AngularNodeAppEngine`.

## Decision
1. **Node.js:** Target **Node.js 22.12+** as the verified primary baseline. Evaluate **Node.js 20.19+** in CI for `@vandanasrenuse/angular-ssr-isolation-core` before lowering `engines.node` (do not change peer/engine declarations without CI evidence).
2. **Angular 19–22:** Primary adapter target, subject to per-version API verification.
3. **Angular 17–18:** Supported for HTTP-based SSR testing and HTML `<script id="ng-state">` inspection; do not promise in-process `CommonEngine` integration.

## Alternatives Considered
1. **Promise Node 20.19+ and Angular 17–22 in-process support immediately:** Unsupported by local/CI verification.
2. **Evidence-based tiered compatibility (Chosen):** Honest guarantees with zero unverified claims.

## Trade-offs
- **Pros:** Prevents false compatibility promises; aligns with Angular 20–22 and Vitest 5.
- **Cons:** Node 20.19+ support remains provisional until CI matrix testing is added.
