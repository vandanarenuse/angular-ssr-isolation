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

- **Phase:** Task 15 Complete — QA Fixes Committed, Pushed & Remote CI Verified
- **Current Milestone:** Committed Task 14 & 15 QA fixes (`fb9675f`, including `QA-006` configurable `redirect` option on `httpTarget`), pushed to `origin/main`, and verified passing `ubuntu-latest` GitHub Actions run `52162153886` (`28/28` Vitest tests, **98.83% Stmts / 92.51% Branch**, `9/9` Angular 22 E2E tests, `13/13` POC tests, both examples). Publication status: **Not Published**.
- **Next Milestone:** Decide on npm publishing or multi-version Angular (v19–v21) verification when ready.
