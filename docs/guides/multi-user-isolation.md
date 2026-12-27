# Multi-User Isolation Testing Guide

Cross-request SSR leaks often happen when server-side code stores user data in module-level variables, shared singletons, or misconfigured caches.

## Recommended Test Pattern

1. **Create two distinct synthetic users** (`user-a` and `user-b`) with unique `createCanary(...)` markers.
2. **Run concurrent rounds** (`concurrency >= 4`, `rounds >= 2`) so requests overlap in flight.
3. **Enable `angularTransferState()`** so leaks inside `<script id="ng-state">` are caught separately from HTML body leaks.
4. **Enable `cacheCheck`** (`expectPrivate: true`, `expectedVary`, `verifyAnonymousFollowUp: true`) on authenticated routes.

## Understanding Findings

- `HTML_CANARY_LEAK`: User B's rendered HTML body contained User A's canary.
- `TRANSFER_STATE_CANARY_LEAK`: User B's `<script id="ng-state">` contained User A's canary (without duplicating `HTML_CANARY_LEAK`).
- `ANONYMOUS_SHARED_RESPONSE_LEAK`: An unauthenticated follow-up request received a synthetic user's canary.
- `CACHE_CONTROL_UNSAFE` / `VARY_HEADER_MISSING`: Response headers allow shared caching or omit required `Vary` keys.
