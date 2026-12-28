# `@vandanasrenuse/angular-ssr-isolation-angular`

Angular-specific Server-Side Rendering (SSR) isolation adapter and `TransferState` (`<script id="...-state">`) inspection plugin for `@vandanasrenuse/angular-ssr-isolation-core`.

**Current version:** `0.2.0`  
**Repository:** https://github.com/vandanarenuse/angular-ssr-isolation

---

## Table of Contents

- [Why Angular SSR Isolation?](#why-angular-ssr-isolation)
- [Package Architecture](#package-architecture)
- [Installation](#installation)
- [Quick Start](#quick-start)
- [TransferState Inspection](#transferstate-inspection)
- [Main Capabilities](#main-capabilities)
- [API Reference](#api-reference)
- [Integration with Core](#integration-with-core)
- [Examples & Documentation](#examples--documentation)
- [Security Considerations](#security-considerations)
- [Compatibility](#compatibility)
- [FAQ](#faq)
- [License](#license)

---

## Why Angular SSR Isolation?

In Angular SSR, a single Node.js server handles concurrent requests from multiple users. If user-specific state is stored in shared singletons, module-level variables, or misconfigured HTTP caches, one user's rendered HTML or serialized `TransferState` can accidentally appear in another user's response.

By combining synthetic users and unique canary markers from `@vandanasrenuse/angular-ssr-isolation-core` with `angularTransferState()`, you can test whether User A's private markers ever leak into User B's HTML or `<script id="ng-state">` hydration payload.

---

## Package Architecture

- **Core (`@vandanasrenuse/angular-ssr-isolation-core`):** Framework-independent isolation engine. Manages synthetic users, executes concurrent requests (`httpTarget` / `handlerTarget`), validates `Cache-Control` / `Vary` headers, redacts secrets, and evaluates findings.
- **Angular Adapter (`@vandanasrenuse/angular-ssr-isolation-angular`):** Angular-specific `IsolationPlugin` (`angularTransferState()`). Uses `parse5` to inspect `<script id="...-state">` payloads and strips them before Core's generic HTML canary check so `TransferState`-only leaks are not double-counted.

```mermaid
flowchart LR
  Suite["createIsolationSuite (Core)"] -->|Concurrent HTTP/Handler| SSR["Angular SSR Server"]
  SSR -->|HTML + ng-state| Plugin["angularTransferState (Angular Adapter)"]
  Plugin -->|TRANSFER_STATE_* findings| Report["Redacted IsolationReport (Core)"]
  Plugin -->|Stripped HTML| CoreCheck["HTML Canary & Cache Checks (Core)"]
  CoreCheck --> Report
```

---

## Installation

```bash
npm install --save-dev @vandanasrenuse/angular-ssr-isolation-angular
```

`@vandanasrenuse/angular-ssr-isolation-core` (`^0.2.0`) and `parse5` (`^8.1.1`) are declared in `dependencies` and installed automatically.

> **Note:** This adapter has **no Angular runtime dependencies** (`@angular/core` or `@angular/ssr` are not required by the package itself) because it inspects serialized SSR HTML and `<script id="...-state">` JSON via `parse5`.

---

## Quick Start

```ts
import {
  createCanary,
  createIsolationSuite,
  httpTarget,
} from '@vandanasrenuse/angular-ssr-isolation-core';
import {
  angularTransferState,
  extractTransferState,
  resolveTransferStateScriptId,
  stripTransferStateScripts,
} from '@vandanasrenuse/angular-ssr-isolation-angular';

// 1. Generate synthetic canary markers for two test users
const canaryA = createCanary('alice');
const canaryB = createCanary('bob');

// 2. Run concurrent SSR isolation checks with the Angular TransferState plugin
const suite = createIsolationSuite({
  target: httpTarget('http://localhost:4000'),
  concurrency: 4,
  rounds: 2,
  plugins: [angularTransferState()], // defaults to <script id="ng-state">
});

const report = await suite.run('/profile', {
  users: [
    {
      id: 'user-a',
      headers: { Authorization: 'Bearer synthetic-token-a' },
      canaries: [canaryA],
    },
    {
      id: 'user-b',
      headers: { Authorization: 'Bearer synthetic-token-b' },
      canaries: [canaryB],
    },
  ],
  cacheCheck: {
    expectPrivate: true,
    expectedVary: ['Cookie', 'Authorization'],
    verifyAnonymousFollowUp: true,
  },
});

console.log('Passed:', report.passed);

// 3. Direct helper usage (optional)
const scriptId = resolveTransferStateScriptId({ appId: 'portal' }); // "portal-state"
const extracted = extractTransferState('<script id="ng-state">{"ok":true}</script>');
const stripped = stripTransferStateScripts(
  '<p>hi</p><script id="ng-state">{"ok":true}</script>',
  ['ng-state'],
);
```

---

## TransferState Inspection

During Angular SSR with hydration enabled, Angular serializes `TransferState` (including `HttpTransferCache` entries) into an inline `<script id="${appId}-state" type="application/json">` element (default `ng-state`).

Because `TransferState` is embedded directly in the HTML response sent to the browser:
- If a server-side leak contaminates `TransferState`, the leaked data is serialized into `<script id="ng-state">`.
- `angularTransferState()` extracts and parses that JSON with `parse5`, checks for other users' synthetic canaries, and emits `TRANSFER_STATE_CANARY_LEAK` (or `TRANSFER_STATE_MALFORMED` if the script is empty, invalid JSON, non-object JSON, or duplicated).
- `transformBodyForHtmlCheck` strips the matching `<script>` tags so Core's HTML check does not emit a duplicate `HTML_CANARY_LEAK` for a `TransferState`-only leak.

---

## Main Capabilities

- **Spec-Compliant HTML Parsing (`parse5`):** Handles arbitrary `<script>` attributes, broken surrounding HTML, nested objects/arrays/primitives, `\u003C`/`\u002F` JSON escapes, and legacy Angular `&q;`/`&a;`/`&s;`/`&l;`/`&g;` HTML entities.
- **Configurable App & Script IDs:** Supports default `'ng-state'`, custom `appId` (`${appId}-state`), explicit `scriptId` overrides, and multiple Angular apps on the same page (`appIds`, `scriptIds`).
- **Malformed & Duplicate Detection:** Flags empty scripts, invalid JSON, non-object JSON, and duplicate matching `<script>` elements.
- **Core `IsolationPlugin` Integration:** Delegates canary lookup and SHA-256 redaction to `@vandanasrenuse/angular-ssr-isolation-core`.

---

## API Reference

### `angularTransferState(options?: AngularTransferStatePluginOptions): IsolationPlugin`
Creates a Core `IsolationPlugin` (`name: 'angular-transfer-state'`) that inspects Angular `TransferState` scripts and strips them before Core HTML checks.
- `options.appId`: Angular `APP_ID` (defaults to `'ng'` -> `'ng-state'`).
- `options.scriptId`: Explicit script ID override (takes precedence over `appId`).
- `options.appIds`: Array of `APP_ID`s when multiple Angular apps render on one page.
- `options.scriptIds`: Array of explicit script IDs.
- `options.checkCanaries`: Toggle cross-user canary checks across the full `TransferState` payload (default `true`).
- `options.expectedKeys`: Optional list of top-level `TransferState` keys that must exist in each inspected payload. Emits `TRANSFER_STATE_MISSING` if the `<script>` tag is absent, or `TRANSFER_STATE_KEY_MISSING` if a configured key is missing. Omitted or empty `expectedKeys` adds no key-presence requirements.
- `options.userScopedKeys`: Optional list of `TransferState` keys holding user-specific data. Each present key is inspected for cross-user canary leakage (including when `checkCanaries` is `false`), emitting `TRANSFER_STATE_CANARY_LEAK` with `details.key` if another user's canary appears.

#### Example: Validating Expected & User-Scoped Keys

```ts
const plugin = angularTransferState({
  expectedKeys: ['/api/profile', 'settings'],
  userScopedKeys: ['/api/profile'],
});
```

#### What `expectedKeys` and `userScopedKeys` Validate (and Limitations)

- **`expectedKeys`** validates **key presence** (`Object.hasOwn` on the parsed JSON object). It distinguishes a missing `<script>` (`TRANSFER_STATE_MISSING`), a malformed `<script>` (`TRANSFER_STATE_MALFORMED`), and a missing individual key (`TRANSFER_STATE_KEY_MISSING`). It does **not** validate the semantic correctness of the value.
- **`userScopedKeys`** targets **canary-based cross-user leak detection** at specific keys.
  - **Limitation of canary-based detection:** If a user-scoped key holds data that does not contain a configured synthetic `canary` from another user, `userScopedKeys` will not detect a leak. Conversely, the mere presence of a `userScopedKey` does **not** prove that the key is isolated.
  - **Not a replacement for backend authorization:** Frontend SSR isolation tests verify server-rendered output for configured synthetic scenarios; they never replace backend authentication, session validation, or authorization checks.

### `extractTransferState(html: string, options?: TransferStateOptions): TransferStateExtractResult`
Parses the matching `<script>` tag from SSR HTML and returns:
```ts
{
  status: 'ok' | 'not_found' | 'malformed';
  scriptId: string;
  data: Record<string, unknown> | null;
  error?: string;
}
```

### `resolveTransferStateScriptId(options?: TransferStateOptions): string`
Resolves `${appId}-state` (default `'ng-state'`), trimming whitespace and falling back to `'ng'` if empty.

### `stripTransferStateScripts(html: string, scriptIds: readonly string[]): string`
Removes all `<script>` elements matching `scriptIds` using `parse5` source offsets.

---

## Integration with Core

1. Core (`createIsolationSuite`) dispatches concurrent requests for `user-a` and `user-b`.
2. Core passes each response to `angularTransferState().inspectResponse(context)`.
3. The plugin inspects `<script id="...-state">` and reports `TRANSFER_STATE_CANARY_LEAK` or `TRANSFER_STATE_MALFORMED` with redacted SHA-256 fingerprints.
4. Core calls `transformBodyForHtmlCheck(body)` to strip the `TransferState` script before running `HTML_CANARY_LEAK` checks on the remaining HTML body.

---

## Examples & Documentation

- [Multi-User Isolation Example](https://github.com/vandanarenuse/angular-ssr-isolation/tree/main/examples/multi-user-isolation)
- [Angular 22 SSR Demo App](https://github.com/vandanarenuse/angular-ssr-isolation/tree/main/apps/demo-angular)
- [Angular SSR Integration Guide](https://github.com/vandanarenuse/angular-ssr-isolation/blob/main/docs/guides/angular-ssr-integration.md)
- [Getting Started Guide](https://github.com/vandanarenuse/angular-ssr-isolation/blob/main/docs/guides/getting-started.md)
- [Core Package README](https://github.com/vandanarenuse/angular-ssr-isolation/blob/main/packages/core/README.md)
- [Changelog](https://github.com/vandanarenuse/angular-ssr-isolation/blob/main/packages/angular/CHANGELOG.md)

---

## Security Considerations

- **Testing & diagnostic tool only:** This package does **not** replace backend authentication or authorization. Frontend/SSR checks are not a security boundary.
- **Configured scope only:** Tests cover only the configured routes, synthetic users, scenarios, and concurrency levels. Passing tests do **not** prove universal SSR security.
- **Synthetic data only:** Never use real user credentials, production cookies, or PII. All canary fingerprints and error messages are redacted via Core's SHA-256 redaction helpers.

---

## Compatibility

- **Verified End-to-End:** Angular **22** (`@angular/core` `^22.3.0`, `@angular/ssr` `^22.3.2`) on **Node.js `v22.22.3`** (Windows and `ubuntu-latest`), TypeScript `6.0.2`, Vitest `5.1.2`.
- **Declared Node.js Engine:** `>=22.12.0`.
- **Unverified:** Angular `17`–`21`, Node.js `20.19+`, and Node.js `24.x` are not yet verified.

---

## FAQ

**Does this package install `@angular/core` or `@angular/ssr`?**  
No. It inspects rendered SSR HTML and `<script id="...-state">` payloads via `parse5`, so it adds zero Angular runtime dependencies.

**What if my Angular app uses a custom `APP_ID`?**  
Pass `angularTransferState({ appId: 'my-app' })` (or `{ scriptId: 'my-custom-state' }`).

**Why doesn't a `TransferState` leak also report `HTML_CANARY_LEAK`?**  
`angularTransferState()` strips the matching `<script>` tag in `transformBodyForHtmlCheck` so you get one clear `TRANSFER_STATE_CANARY_LEAK` finding instead of duplicate alerts.

---

## License

MIT License — Copyright (c) 2026 Bluebenz Digitization. See [LICENSE](https://github.com/vandanarenuse/angular-ssr-isolation/blob/main/packages/angular/LICENSE).
