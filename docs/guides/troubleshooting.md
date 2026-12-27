# Troubleshooting

## 1. PowerShell: `npm.ps1 cannot be loaded because running scripts is disabled`
On Windows PowerShell with restricted execution policy, run `npm.cmd` and `npx.cmd` instead of `npm` / `npx`:
```powershell
npm.cmd run build
npm.cmd test
```

## 2. Angular 22 SSR returns `400 Bad Request: URL with hostname "127.0.0.1" is not allowed`
Angular 22's `AngularNodeAppEngine` blocks unrecognized `Host` headers by default. Configure `allowedHosts` in `src/server.ts`:
```ts
const angularApp = new AngularNodeAppEngine({
  allowedHosts: ['localhost:*', '127.0.0.1:*'],
});
```

## 3. `Cannot find module '@vandanasrenuse/angular-ssr-isolation-core'` when running examples
Build the workspace packages first so `dist/` files exist:
```bash
npm run build
```

## 4. `MODULE_TYPELESS_PACKAGE_JSON` warning in Node.js
Ensure your project or example `package.json` includes `"type": "module"` when using ESM `.js` / `.mjs` imports.
