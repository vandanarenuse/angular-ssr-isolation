# Project Memory — Angular SSR Isolation

## Project Mission

Provide a developer-friendly, reliable toolkit for testing and verifying Server-Side Rendering (SSR) request and state isolation in Node.js/TypeScript applications, with first-class integration for Angular SSR.

## Project Objectives

1. Build `@angular-ssr-isolation/core` (`packages/core`): a framework-independent Node.js/TypeScript SSR isolation testing engine.
2. Build `@angular-ssr-isolation/angular` (`packages/angular`): an Angular SSR integration package for `TransferState` (`ng-state`) and verified Angular 19–22 SSR adapters.
3. Create a separate Angular demo application (`apps/demo-angular`) using synthetic data only to demonstrate SSR state leakage and isolation verification.
4. Provide working examples (`examples/basic-ssr`, `examples/multi-user-isolation`) for common SSR isolation testing workflows.
5. Maintain comprehensive automated tests (`tests/`) and clear documentation (`docs/`).

## Architecture Principles

- **Two-Package MVP:** Focus initial release on `@angular-ssr-isolation/core` and `@angular-ssr-isolation/angular` (no CLI/meta-package in MVP).
- **Separation of Concerns:** Keep `@angular-ssr-isolation/core` completely independent of Angular.
- **Optional Runner Integrations:** Integrate with Vitest (1st) and `node:test` (2nd) in MVP, Playwright later — never build a competing test runner.
- **Strict Redaction & Honest Scope:** Never log real credentials/tokens; never claim passing tests prove universal security or internal cache-key collision safety without instrumentation.
- **Evidence-Based Compatibility:** Verify Node.js (22.12+ primary, 20.19+ provisional) and Angular (19–22 primary adapter target subject to verification; 17–18 HTTP/HTML only) before promising support.

## Development Standards

- **Language:** TypeScript (strict typing) on Node.js `>=22.12.0`.
- **Monorepo Layout:** Workspace-based organization (`packages/*`, `apps/*`, `examples/*`).
- **Documentation Integrity:** Keep `PROJECT_MEMORY.md`, `docs/progress.md`, `docs/architecture/`, and `docs/decisions/` updated as tasks progress.
- **No Unverified Claims:** Only report tested, verified behavior and cited research sources.

## Current Project Status

- **Phase:** Task 14 Complete — Comprehensive QA, Negative Testing, Regression & Security Audit
- **Current Milestone:** Fixed 3 High and 2 Medium defects (`QA-001`–`QA-005`), added negative/stress tests up to 50 concurrent users, achieved **98.83% statement / 92.43% branch** coverage across Core & Angular packages (`27/27` Vitest tests, `9/9` Angular 22 SSR E2E tests, `13/13` POC tests passing). Publication status: **Not Published**.
- **Next Milestone:** Commit & push Task 14 QA fixes to verify remote Ubuntu CI, or decide on npm publishing.
