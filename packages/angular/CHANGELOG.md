# Changelog — `@vandanasrenuse/angular-ssr-isolation-angular`

## 0.2.0 – TransferState Key Validation & Reporting Integration

### Added

- **Expected TransferState Key Validation (`expectedKeys`):** Validates top-level own-property presence (`Object.hasOwn`) in parsed `<script id="...-state">` JSON payloads, distinguishing missing scripts (`TRANSFER_STATE_MISSING`), malformed payloads (`TRANSFER_STATE_MALFORMED`), and missing individual keys (`TRANSFER_STATE_KEY_MISSING`). Omitted or empty `expectedKeys` adds no requirements.
- **User-Scoped Key Canary Inspection (`userScopedKeys`):** Targets cross-user synthetic-canary inspection at specific TransferState keys (active even when `checkCanaries: false`) and attributes leaks with `details.key` while deduplicating against full-payload canary scans.
- **Core Reporting Integration:** `TRANSFER_STATE_MISSING` and `TRANSFER_STATE_KEY_MISSING` are integrated with Core's `formatIsolationReport()` remediation guidance.
- **Tests, Examples & Documentation:** Added `transfer-state-keys.test.ts`, updated `apps/demo-angular/tests/ssr-isolation.e2e.test.ts` and `examples/multi-user-isolation/index.mjs`, and documented key-validation semantics.

### Changed

- Updated `@vandanasrenuse/angular-ssr-isolation-core` dependency to `^0.2.0`.

### Limitations

- `expectedKeys` validates top-level key presence only, not deep schema correctness.
- `userScopedKeys` relies on synthetic canary detection and cannot detect arbitrary user-data leakage when values do not contain a configured synthetic canary.

## 0.1.2 – Documentation & npm Presentation Release

### Documentation

- Added comprehensive `README.md` with architecture diagram, installation instructions, Quick Start, TransferState inspection guide, full API reference, security considerations, compatibility matrix, and FAQ.

### Changed

- Updated `@vandanasrenuse/angular-ssr-isolation-core` dependency to `^0.1.2`.

## 0.1.1 – Personal npm Scope Migration

### Changed

- Migrated package name from `@angular-ssr-isolation/angular` to `@vandanasrenuse/angular-ssr-isolation-angular` and updated Core dependency to `@vandanasrenuse/angular-ssr-isolation-core@^0.1.1` (original `@angular-ssr-isolation/angular@0.1.0` was not published to npm).

## 0.1.0 – Initial Release

### Added

- **Angular TransferState Extraction (`extractTransferState`):** Parses `<script id="...-state">` JSON payloads from SSR HTML using `parse5` (`^8.1.1`), handling nested objects, arrays, primitives, `\u003C`/`\u002F` escapes, legacy `&q;`/`&a;`/`&s;`/`&l;`/`&g;` entities, and reporting missing, empty, malformed JSON, or duplicate matching script tags.
- **Configurable App ID & Script ID (`resolveTransferStateScriptId`):** Resolves `${appId}-state` (default `'ng-state'`) or explicit `scriptId` overrides, with whitespace/empty fallback to `'ng'`.
- **Core Plugin Integration (`angularTransferState`):** Implements Core's `IsolationPlugin` contract (`@vandanasrenuse/angular-ssr-isolation-core`), supporting single or multiple Angular apps (`appId`, `scriptId`, `appIds`, `scriptIds`) and `checkCanaries` toggling (`TRANSFER_STATE_CANARY_LEAK`, `TRANSFER_STATE_MALFORMED`).
- **Non-Duplicate HTML Evaluation (`stripTransferStateScripts`):** Strips matching TransferState `<script>` elements via `parse5` source offsets before Core's HTML canary check so TransferState-only leaks do not produce duplicate `HTML_CANARY_LEAK` findings.

### Verified Environment

- **Node.js:** `>=22.12.0` (verified on `v22.22.3`, Windows and `ubuntu-latest`).
- **Angular:** Verified end-to-end against **Angular 22** (`@angular/core` `^22.3.0`, `@angular/ssr` `^22.3.2`). Angular 17–21 compatibility is not yet verified.
