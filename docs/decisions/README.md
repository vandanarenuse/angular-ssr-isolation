# Architecture Decision Records (ADR)

This directory contains Architecture Decision Records for **Angular SSR Isolation**.

## Decision Index

| ID | Title | Status | Reasons & Trade-offs |
| :--- | :--- | :--- | :--- |
| [ADR-0001](0001-framework-independent-core.md) | Framework-Independent Core (`@vandanasrenuse/angular-ssr-isolation-core`) | Proposed (Ready for Final Approval) | **Reason:** Keep HTTP concurrency, synthetic sessions, canary HTML diffing, `Cache-Control`/`Vary` validation, and redacted reporting independent of Angular. **Trade-off:** Extra package boundary vs. clean reusability. |
| [ADR-0002](0002-angular-adapter-architecture.md) | Angular Adapter Architecture (`@vandanasrenuse/angular-ssr-isolation-angular`) | Proposed (Ready for Final Approval) | **Reason:** Isolate `extractTransferState(html)` and `angularTransferState()` (`ng-state`) validation behind core's plugin interface; defer CLI/meta-package. **Trade-off:** Requires maintaining plugin contract. |
| [ADR-0003](0003-testing-integration-strategy.md) | Testing Integration Strategy (Vitest First, Optional) | Proposed (Ready for Final Approval) | **Reason:** Integrate with Vitest (1st) and `node:test` (2nd) in MVP; defer Playwright to post-MVP; avoid building a custom test runner. **Trade-off:** Relies on host runner for watch mode/UI. |
| [ADR-0004](0004-public-api-design.md) | Imperative Fluent Public API (Two-Package MVP) | Proposed (Ready for Final Approval) | **Reason:** Best TypeScript ergonomics in Vitest/`node:test` without CLI/meta-package overhead in MVP. **Trade-off:** Requires writing a test file instead of a standalone CLI config. |
| [ADR-0005](0005-compatibility-strategy.md) | Node.js & Angular Compatibility Strategy | Proposed (Ready for Final Approval) | **Reason:** Target Node.js 22.12+ (verified) with provisional 20.19+ evaluation; HTTP/`ng-state` across Angular 17–22; Angular 19–22 primary adapter target subject to API verification. **Trade-off:** No unverified in-process `CommonEngine` promises. |
