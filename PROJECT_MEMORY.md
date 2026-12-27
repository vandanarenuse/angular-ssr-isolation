# Project Memory — Angular SSR Isolation

## Project Mission

Provide a developer-friendly, reliable toolkit for testing and verifying Server-Side Rendering (SSR) request and state isolation in Node.js/TypeScript applications, with first-class integration for Angular SSR.

## Project Objectives

1. Build `@vandanasrenuse/angular-ssr-isolation-core` (`packages/core`): a framework-independent Node.js/TypeScript SSR isolation testing engine.
2. Build `@vandanasrenuse/angular-ssr-isolation-angular` (`packages/angular`): an Angular SSR integration package for `TransferState` (`ng-state`) and verified Angular 19–22 SSR adapters.
3. Create a separate Angular demo application (`apps/demo-angular`) using synthetic data only to demonstrate SSR state leakage and isolation verification.
4. Provide working examples (`examples/basic-ssr`, `examples/multi-user-isolation`) for common SSR isolation testing workflows.
5. Maintain comprehensive automated tests (`tests/`) and clear documentation (`docs/`).

## Architecture Principles

- **Two-Package MVP:** Focus initial release on `@vandanasrenuse/angular-ssr-isolation-core` and `@vandanasrenuse/angular-ssr-isolation-angular` (no CLI/meta-package in MVP).
- **Separation of Concerns:** Keep `@vandanasrenuse/angular-ssr-isolation-core` completely independent of Angular.
- **Optional Runner Integrations:** Integrate with Vitest (1st) and `node:test` (2nd) in MVP, Playwright later — never build a competing test runner.
- **Strict Redaction & Honest Scope:** Never log real credentials/tokens; never claim passing tests prove universal security or internal cache-key collision safety without instrumentation.
- **Evidence-Based Compatibility:** Verify Node.js (22.12+ primary, 20.19+ provisional) and Angular (19–22 primary adapter target subject to verification; 17–18 HTTP/HTML only) before promising support.

## Development Standards

- **Language:** TypeScript (strict typing) on Node.js `>=22.12.0`.
- **Monorepo Layout:** Workspace-based organization (`packages/*`, `apps/*`, `examples/*`).
- **Documentation Integrity:** Keep `PROJECT_MEMORY.md`, `docs/progress.md`, `docs/architecture/`, and `docs/decisions/` updated as tasks progress.
- **No Unverified Claims:** Only report tested, verified behavior and cited research sources.

## Current Project Status

- **Phase:** Task 22 Complete — Personal npm Scope Migration (`@vandanasrenuse/angular-ssr-isolation-*@0.1.1`)
- **Current Milestone:** Migrated active manifests, source, tests, examples, lockfile, and documentation to `@vandanasrenuse/angular-ssr-isolation-core@0.1.1` and `@vandanasrenuse/angular-ssr-isolation-angular@0.1.1` (preserving historical `v0.1.0` tag and `docs/releases/v0.1.0.md`). Publication status: **Not Published**.
- **Next Milestone:** Commit & push migration changes, verify `ubuntu-latest` CI, tag `v0.1.1`, and publish Core then Angular.
