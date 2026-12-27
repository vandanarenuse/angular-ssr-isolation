# `@vandanasrenuse/angular-ssr-isolation-angular`

Angular SSR isolation adapter and `TransferState` (`<script id="...-state">`) inspection plugin for `@vandanasrenuse/angular-ssr-isolation-core`.

## Installation

```bash
npm install --save-dev @vandanasrenuse/angular-ssr-isolation-core @vandanasrenuse/angular-ssr-isolation-angular
```

## Public API

- `extractTransferState(html, options?)` — Parses `<script id="${appId}-state">` (default `ng-state`) using `parse5` (WHATWG HTML5 parser). Handles missing, empty, malformed JSON, duplicate script elements, `\u003C`/`\u002F` escapes, and legacy `&q;`/`&a;`/`&s;`/`&l;`/`&g;` entities.
- `resolveTransferStateScriptId(options?)` — Resolves `${appId}-state` or explicit `scriptId`.
- `angularTransferState(options?)` — Implements Core's `IsolationPlugin` interface (`transformBodyForHtmlCheck` + `inspectResponse`), supporting single or multiple Angular apps (`appId`, `scriptId`, `appIds`, `scriptIds`).

## Limitations

- Tested against synthetic Angular-style `TransferState` HTML fixtures, not a live Angular SSR application yet.
- Does not automatically classify unmarked `TransferState` keys as public vs. private; relies on developer-supplied synthetic canaries.
- Requires zero Angular runtime dependencies (`@angular/core` / `@angular/ssr` are not required for HTML `TransferState` inspection).
