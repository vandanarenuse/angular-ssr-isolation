# QA Defects Register

> **Audit Date:** 2026-12-28
> **Status:** All High and Medium defects discovered during QA have been fixed and covered by regression tests.

| ID | File & Line | Severity | Scenario | Root Cause | Status & Fix |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **QA-001** | `packages/core/src/runner.ts:96-97` | **High** | Negative (`concurrency: NaN`, `rounds: 0`) | `Math.max(1, NaN)` evaluates to `NaN`, causing an infinite loop in batch slicing (`i += NaN`). | **Fixed:** Added `assertPositiveInteger()` throwing `RangeError` for non-finite or `< 1` values. Regression test in `packages/core/tests/qa-negative.test.ts`. |
| **QA-002** | `packages/core/src/runner.ts:104-112` | **High** | Negative (`users: []`, duplicate `user.id`, blank `id`) | Empty `users` silently returned `passed: true` (`0` requests); duplicate `user.id` overwrote `counts`. | **Fixed:** Added validation throwing explicit `Error` on empty `users`, blank `id`, or duplicate `user.id`. Regression test in `packages/core/tests/qa-negative.test.ts`. |
| **QA-003** | `packages/core/src/evaluator.ts:30-45` | **High** | Negative (plugin throws or returns non-array) | Unhandled plugin exceptions aborted `Promise.all` without redacted diagnostics. | **Fixed:** Wrapped `inspectResponse` and `transformBodyForHtmlCheck` in `try/catch` + `Array.isArray()` check, emitting redacted `PLUGIN_ERROR` findings. Regression test in `packages/core/tests/qa-negative.test.ts`. |
| **QA-004** | `packages/core/src/canary.ts:6-14` | **Medium** | Negative (5,000-char label or non-string runtime input) | Unbounded label length and unguarded `.toLowerCase()` call. | **Fixed:** Guarded `typeof label === 'string'` and capped sanitized label to `48` chars. Regression test in `packages/core/tests/qa-negative.test.ts`. |
| **QA-005** | `packages/angular/src/transfer-state.ts:15-22` | **Medium** | Negative (`appId: ""` or whitespace) | Empty `appId` produced `"-state"` instead of defaulting to `"ng-state"`. | **Fixed:** Trimmed `scriptId` and `appId`, falling back to `'ng'`. Regression test in `packages/angular/tests/qa-negative.test.ts`. |
| **QA-006** | `packages/core/src/targets.ts:43-50` | **Low** | Negative (unexpected HTTP 302 redirect) | `fetch` defaulted to `redirect: 'follow'` without a way to block or inspect redirects. | **Fixed:** Added `redirect?: RequestRedirect` option to `httpTarget()` (default `'follow'`; supports `'manual'` and `'error'`). Regression test in `packages/core/tests/qa-negative.test.ts`. |
