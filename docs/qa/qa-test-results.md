# QA Test Results

> **Date:** 2026-12-28
> **Environment:** Node.js `v22.22.3`, npm `10.9.8`, Angular `22.3.x`, TypeScript `6.0.2`, Vitest `5.1.2` (`@vitest/coverage-v8`).

## 1. Execution Summary

| Suite / Command | Result | Scope & Counts |
| :--- | :---: | :--- |
| `npm.cmd run build` | **PASS** | `@vandanasrenuse/angular-ssr-isolation-core` + `@vandanasrenuse/angular-ssr-isolation-angular` (`tsc`) |
| `npx.cmd vitest run --coverage` | **PASS** | **27/27 tests** across `4` files (`core.test.ts` 7, `core/qa-negative.test.ts` 10, `angular.test.ts` 7, `angular/qa-negative.test.ts` 3) |
| `npm.cmd run test:e2e` | **PASS** | **9/9 tests** across `2` files (`ssr-isolation.e2e.test.ts` 5, `qa-negative.e2e.test.ts` 4) against real Angular 22 SSR `server.mjs` |
| `node --test packages/core/poc/poc.test.ts` | **PASS** | **13/13 tests** preserved |
| `node examples/basic-ssr/index.mjs` | **PASS** | Exit code `0` (isolated PASS + deliberate leak FAIL) |
| `node examples/multi-user-isolation/index.mjs` | **PASS** | Exit code `0` (isolated PASS + deliberate leak FAIL) |

## 2. V8 Code Coverage (`npx.cmd vitest run --coverage`)

| File / Package | % Stmts | % Branch | % Funcs | % Lines |
| :--- | ---: | ---: | ---: | ---: |
| **All files** | **98.83** | **92.43** | **100** | **99.18** |
| `packages/core/src` | **100** | **93.27** | **100** | **100** |
| `packages/angular/src` | **96.62** | **90.90** | **100** | **97.64** |

## 3. Concurrency & Stress Results

- **10 users (`concurrency: 10`, `rounds: 2`):** 20 requests, `passed: true`, `0` findings.
- **25 users (`concurrency: 25`, `rounds: 2`):** 50 requests, `passed: true`, `0` findings.
- **50 users (`concurrency: 50`, `rounds: 2`):** 100 requests, `passed: true`, `0` findings.
- **10 concurrent users against real Angular 22 SSR server:** 10 requests, `passed: true`, `0` findings.

## 4. Compatibility & Limitations

- **Verified:** Node.js `v22.22.3`, Angular `22.3.x`, TypeScript `6.0.2`.
- **Unverified / Unsupported:** Node.js `20.19+` (Vitest 5 & Angular 22 require Node 22+), Node.js `24.x`, and Angular `17`–`21`.
- **GitHub Actions:** Latest local QA edits have not been pushed yet; remote CI run `52160677866` passed prior to Task 14 changes.
