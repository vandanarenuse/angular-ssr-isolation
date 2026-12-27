# Angular SSR Integration Guide (`@vandanasrenuse/angular-ssr-isolation-angular`)

`@vandanasrenuse/angular-ssr-isolation-angular` inspects Angular's serialized `TransferState` (`<script id="...-state">`) using `parse5`.

## Verified Compatibility

- **Verified:** Angular **22** (`@angular/core` `^22.3.0`, `@angular/ssr` `^22.3.2`) in `apps/demo-angular` on Node.js `v22.22.3`.
- **Not yet verified:** Angular 17–21.

## Plugin Configuration (`angularTransferState`)

```ts
import { angularTransferState } from '@vandanasrenuse/angular-ssr-isolation-angular';

// Default: inspects <script id="ng-state">
const defaultPlugin = angularTransferState();

// Custom Angular APP_ID -> <script id="portal-state">
const customApp = angularTransferState({ appId: 'portal' });

// Multiple Angular apps on one page
const multiApp = angularTransferState({ appIds: ['shell', 'widget'] });
```

## Standalone Extraction (`extractTransferState`)

```ts
import { extractTransferState } from '@vandanasrenuse/angular-ssr-isolation-angular';

const result = extractTransferState(html, { appId: 'ng' });
if (result.status === 'ok') {
  console.log(result.data);
}
```

`result.status` is `'ok'`, `'not_found'`, or `'malformed'` (empty script, invalid JSON, non-object JSON, or duplicate matching `<script>` tags).

## Angular 22 `allowedHosts` Note

Angular 22's `AngularNodeAppEngine` enforces `allowedHosts` by default. For local testing in `src/server.ts`, explicitly allow localhost:

```ts
const angularApp = new AngularNodeAppEngine({
  allowedHosts: ['localhost:*', '127.0.0.1:*'],
});
```
