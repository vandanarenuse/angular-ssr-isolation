# Multi-User SSR Isolation Example

Runnable example demonstrating `@vandanasrenuse/angular-ssr-isolation-core` + `@vandanasrenuse/angular-ssr-isolation-angular` (`angularTransferState()`) with two synthetic users, `TransferState` (`<script id="ng-state">`) `expectedKeys` and `userScopedKeys` inspection, `expectedStatus` validation, `Cache-Control`/`Vary` validation, anonymous follow-up checks, deliberate test-only leakage, and `formatIsolationReport()` output.

## Key Semantics & Limitations

- `expectedKeys` checks top-level key presence on the parsed `TransferState` JSON object.
- `userScopedKeys` relies on synthetic canary detection and does not prove isolation if user-specific values lack canaries.
- Unexpected HTTP statuses produce structured `UNEXPECTED_HTTP_STATUS` findings.
- `formatIsolationReport()` only formats an existing `IsolationReport`; it performs no additional security checks.
- SSR isolation testing does not replace backend authentication or authorization.

## Run

From the workspace root (after `npm run build`):

```bash
node examples/multi-user-isolation/index.mjs
```
