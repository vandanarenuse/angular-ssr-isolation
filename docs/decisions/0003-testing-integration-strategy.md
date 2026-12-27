# ADR-0003: Testing Integration Strategy

- **Status:** Proposed (Ready for Final Approval)
- **Date:** 2026-12-28

## Context
Developers already use Vitest, `node:test`, or Playwright. Building a standalone test runner or CLI meta-package in MVP adds unnecessary scope.

## Decision
Keep all test-runner integrations **optional**. Expose async, promise-based APIs returning `IsolationReport`:
1. **Vitest** integration first (MVP).
2. **`node:test`** compatibility (MVP).
3. **Playwright** integration later (post-MVP).

## Alternatives Considered
1. **Custom standalone test runner / CLI:** High maintenance, duplicates mature tools.
2. **Optional runner integrations (Chosen):** Minimal dependencies and zero lock-in.

## Trade-offs
- **Pros:** Fits Angular's Vite/Vitest ecosystem while keeping `packages/core` usable with zero-dep `node:test`.
- **Cons:** No standalone CLI runner in MVP.
