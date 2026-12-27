# Multi-User SSR Isolation Example

Runnable example demonstrating `@vandanasrenuse/angular-ssr-isolation-core` + `@vandanasrenuse/angular-ssr-isolation-angular` (`angularTransferState()`) with two synthetic users, `TransferState` (`<script id="ng-state">`) inspection, `Cache-Control`/`Vary` validation, anonymous follow-up checks, and deliberate test-only leakage.

## Run

From the workspace root (after `npm run build`):

```bash
node examples/multi-user-isolation/index.mjs
```
