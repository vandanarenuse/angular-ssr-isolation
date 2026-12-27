# Basic SSR Isolation Example

Minimal runnable example showing how to use `@vandanasrenuse/angular-ssr-isolation-core` (`createCanary`, `createIsolationSuite`, `httpTarget`) against a local HTTP SSR endpoint.

## Run

From the workspace root (after `npm run build`):

```bash
node examples/basic-ssr/index.mjs
```

## What It Demonstrates

1. **Isolated mode (`passed: true`):** User A and User B each receive only their own synthetic canary.
2. **Deliberate test-only leak (`passed: false`):** User B receives User A's canary, producing an `HTML_CANARY_LEAK` finding with a redacted SHA-256 fingerprint.
