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

- **Phase:** Task 13 Phase 2 Complete — MIT License & Package Keywords Added
- **Current Milestone:** Identical MIT `LICENSE` (`Copyright (c) 2026 Bluebenz Digitization`) added to root, `packages/core`, and `packages/angular`; npm `keywords` added to both manifests; `npm.cmd pack --dry-run` verified (`core`: 35 files, `11.9 kB`; `angular`: 19 files, `6.8 kB`). Publication status: **Not Published**.
- **Next Milestone:** Obtain real GitHub repository URL and approval for Git initialization, commit, push, and live Ubuntu CI verification.
