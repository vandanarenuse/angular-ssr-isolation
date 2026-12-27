# Compatibility Matrix & Adapter Strategy

> **Verification Date:** 2026-12-28
> **Evidence Policy:** Only verified registry/documentation facts are marked verified. Unverified environments are explicitly marked `Unverified`.

## 1. Node.js Compatibility Investigation (`packages/core`)

| Requirement / API | Node.js `20.19+` | Node.js `22.12+` | Notes |
| :--- | :--- | :--- | :--- |
| **`node:test` runner** | **Stable** (since v20.0.0) | **Stable** | Zero-dep test execution |
| **`node:crypto` / `node:http`** | **Stable** | **Stable** | Canary generation & HTTP server |
| **Global `fetch` / `Request` / `Response`** | Available by default (officially experimental in v20; stabilized in v21.0.0) | **Stable** | Used for concurrent HTTP execution |
| **Angular `@angular/core` support** | Supported by v19 (`^20.11.1`), v20 (`^20.19.0`), v21 (`^20.19.0`) | Supported by v18–v21 (`>=22.12.0`); v22 requires `^22.22.3` | Verified via `registry.npmjs.org` |
| **Vitest `5.1.2` support** | **Not supported** (`^22.12.0 \|\| ^24.0.0 \|\| >=26.0.0`) | **Supported** | Older Vitest v3/v4 supported Node 20 |
| **Local Workspace Verification** | **Unverified** (not installed locally) | **Verified** (`v22.22.3` installed locally) | CI matrix needed before claiming 20.19+ |

**Conclusion:** `packages/core` uses only Node.js built-ins (`fetch`, `node:crypto`) and *can* target `^20.19.0 || >=22.12.0` once verified in CI, **but** we will not set `engines.node` below `>=22.12.0` in peer/engine declarations until Node.js 20.19+ is tested in CI.

---

## 2. Angular 17–22 Compatibility Matrix (Verified Metadata)

| Angular Major | Latest Verified (`@angular/core` / `@angular/ssr`) | Node.js `engines` (`@angular/core`) | TypeScript `peerDependencies` (`@angular/compiler-cli`) | Primary SSR Engine | HTTP & `ng-state` Inspection | In-Process Adapter Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **v17** | `17.3.12` / `17.3.17` | `^18.13.0 \|\| >=20.9.0` | `>=5.2 <5.5` | `CommonEngine` | **Compatible** (HTTP + HTML `ng-state` only) | Not planned (legacy `CommonEngine`) |
| **v18** | `18.2.14` / `18.2.21` | `^18.19.1 \|\| ^20.11.1 \|\| >=22.0.0` | `>=5.4 <5.6` | `CommonEngine` | **Compatible** (HTTP + HTML `ng-state` only) | Not planned (legacy `CommonEngine`) |
| **v19** | `19.2.25` / `19.2.27` | `^18.19.1 \|\| ^20.11.1 \|\| >=22.0.0` | `>=5.5 <5.9` | `AngularAppEngine` / `AngularNodeAppEngine` (+ `CommonEngine`) | **Compatible** | **Primary target (subject to API verification)** |
| **v20** | `20.3.36` / `20.3.43` | `^20.19.0 \|\| ^22.12.0 \|\| >=24.0.0` | `>=5.8 <6.0` | `AngularAppEngine` / `AngularNodeAppEngine` | **Compatible** | **Primary target (subject to API verification)** |
| **v21** | `21.2.28` / `21.2.34` | `^20.19.0 \|\| ^22.12.0 \|\| >=24.0.0` | `>=5.9 <6.1` | `AngularAppEngine` / `AngularNodeAppEngine` | **Compatible** | **Primary target (subject to API verification)** |
| **v22** | `22.3.4` / `22.3.2` | `^22.22.3 \|\| ^24.15.0 \|\| >=26.0.0` | `>=6.0 <6.1` | `AngularAppEngine` / `AngularNodeAppEngine` (`CommonEngine` deprecated) | **Compatible** | **Primary target (verified `app-engine.ts` source)** |

### `CommonEngine` vs `AngularAppEngine` / `AngularNodeAppEngine`
- **`CommonEngine` (v17–v18, deprecated in v22):** Low-level HTML string renderer requiring manual Express request/response mapping and provider setup.
- **`AngularAppEngine` / `AngularNodeAppEngine` (v19–v22):** High-level Web API (`Request`/`Response`) engine handling hybrid routing (`ServerRoute`/`RenderMode`), `REQUEST_CONTEXT`, and security options (`allowedHosts`, `trustProxyHeaders`).
- **Policy:** Do **not** promise in-process integration for any Angular version until tested against that version's verified APIs.
