# `apps/demo-angular` — Angular 22 SSR Isolation Demo

A minimal standalone Angular 22 SSR application used to verify `@vandanasrenuse/angular-ssr-isolation-core` and `@vandanasrenuse/angular-ssr-isolation-angular` against a real Angular Node.js Express SSR server (`AngularNodeAppEngine`).

> **Security Note:** All synthetic identities (`user-a`, `user-b`), `Authorization: Bearer synthetic-token-*` headers, cookies (`sid=synthetic-*`), and `X-Demo-Canary` / `X-Demo-Leak-Mode` headers are **for local verification only**. They are not a production authentication system.

## Commands (from workspace root)

```bash
npm run build        # Build @vandanasrenuse/angular-ssr-isolation-core and @vandanasrenuse/angular-ssr-isolation-angular
npm run build:demo   # Build Angular 22 SSR demo (apps/demo-angular/dist/demo-angular)
npm run serve:demo   # Start local SSR server on http://localhost:4000
npm run test         # Run Core + Angular package tests
npm run test:e2e     # Run E2E SSR isolation tests against the real Angular 22 SSR server
```

## Switching Between Isolated and Deliberate Leak Modes

- **Isolated mode (default):** Each request renders only its own synthetic `userId` and canary into HTML and `TransferState` (`demoProfileState` inside `<script id="ng-state">`).
- **Deliberate leak modes (test-only):** Pass `DEMO_LEAK_MODE` env var or `X-Demo-Leak-Mode` request header:
  - `leak-both`: User B receives User A's canary in both HTML and `TransferState`.
  - `leak-transfer-state-only`: User B's HTML has User B's marker, while `TransferState` leaks User A's canary.
  - `leak-anonymous`: Anonymous follow-up receives User A's canary.
- **Unsafe cache mode (test-only):** Pass `X-Demo-Cache-Mode: unsafe-public` to emit `Cache-Control: public, max-age=60` without `Vary`.

## Known Limitations

- Verifies **Angular 22** (`22.3.x`) SSR only; does not claim Angular 17–21 compatibility.
- Uses HTTP-level `httpTarget()` against the built `server.mjs` process; cache validation checks observable HTTP headers and follow-up responses, not internal cache-key collisions.
