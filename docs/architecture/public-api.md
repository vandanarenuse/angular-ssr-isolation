# Public API Design Proposal (MVP)

> **Status:** Validated Proposal (Task 4). Focused on the two MVP packages: `@vandanasrenuse/angular-ssr-isolation-core` and `@vandanasrenuse/angular-ssr-isolation-angular` (no CLI/meta-package in MVP).

## 1. API Design Approaches Compared

### Approach A: Imperative Fluent Builder + Assertion Helpers (Recommended)
- **Pros:** Strong TypeScript inference, composes cleanly inside Vitest and `node:test`, works identically with HTTP URLs and optional `Request -> Response` handlers, zero runner lock-in.
- **Cons:** Requires writing a test file in Vitest/`node:test` rather than running a standalone CLI.

### Approach B: Declarative Config-Only Schema + CLI
- **Pros:** Zero test-file boilerplate for simple CI checks.
- **Cons:** Awkward for dynamic server startup/teardown (`beforeAll`/`afterAll`) and custom assertions; adds CLI/meta-package maintenance overhead.

**Decision:** Adopt **Approach A** for the MVP. Defer any CLI/meta-package until the two core packages are proven.

---

## 2. Core Public API (`@vandanasrenuse/angular-ssr-isolation-core` — Implemented)

```typescript
export interface HttpExecutionTarget {
  kind: 'http';
  baseUrl: string;
  timeoutMs?: number;
}

export type RequestHandler = (request: Request) => Promise<Response> | Response;

export interface HandlerExecutionTarget {
  kind: 'handler';
  handler: RequestHandler;
  baseUrl?: string;
}

export type ExecutionTarget = HttpExecutionTarget | HandlerExecutionTarget;

export declare function httpTarget(
  baseUrl: string,
  options?: { timeoutMs?: number },
): HttpExecutionTarget;

export declare function handlerTarget(
  handler: RequestHandler,
  options?: { baseUrl?: string },
): HandlerExecutionTarget;

export interface IsolationPlugin {
  name: string;
  transformBodyForHtmlCheck?(body: string): string;
  inspectResponse(context: ResponseInspectionContext): IsolationFinding[];
}
```

```typescript
export interface SyntheticUser {
  id: string;
  headers?: Record<string, string>;
  cookies?: Record<string, string>;
  /** Synthetic private markers that MUST NOT appear in another user's response. */
  canaries: string[];
}

export interface IsolationPlugin {
  name: string;
  inspectResponse?(ctx: ResponseInspectionContext): IsolationFinding[];
}

export interface IsolationSuiteOptions {
  /** Base HTTP URL of the running SSR server (e.g., http://localhost:4000). */
  target: string;
  concurrency?: number; // default: 4
  rounds?: number;      // default: 3
  seed?: number;
  plugins?: IsolationPlugin[];
  redactPatterns?: RegExp[];
}

export interface CacheValidationOptions {
  /** Expect private/no-store Cache-Control on authenticated responses. */
  expectPrivate?: boolean;
  /** Verify Vary includes expected headers (e.g., ['Cookie', 'Authorization']). */
  expectedVary?: string[];
  /** Follow an authenticated request with an anonymous request to detect shared-response leaks. */
  verifyAnonymousFollowUp?: boolean;
}

export interface IsolationFinding {
  code: string;
  severity: 'error' | 'warning';
  route: string;
  message: string;
  affectedUsers: string[];
  details?: Record<string, unknown>; // always redacted
}

export interface IsolationReport {
  passed: boolean;
  testedRoutes: string[];
  totalRequests: number;
  findings: IsolationFinding[];
  disclaimer: string;
}

export declare function createCanary(label: string): string;
export declare function createIsolationSuite(options: IsolationSuiteOptions): IsolationSuite;
```

---

## 3. Angular Public API (`@vandanasrenuse/angular-ssr-isolation-angular` — Implemented)

```typescript
import type { IsolationPlugin } from '@vandanasrenuse/angular-ssr-isolation-core';

export interface TransferStateOptions {
  /** Angular APP_ID used to construct `<script id="${appId}-state">`. Defaults to `'ng'`. */
  appId?: string;
  /** Explicit script element ID override (takes precedence over `appId`). */
  scriptId?: string;
}

export interface TransferStateExtractResult {
  status: 'ok' | 'not_found' | 'malformed';
  scriptId: string;
  data: Record<string, unknown> | null;
  error?: string;
}

export interface AngularTransferStatePluginOptions extends TransferStateOptions {
  checkCanaries?: boolean;
  appIds?: readonly string[];
  scriptIds?: readonly string[];
}

export declare function resolveTransferStateScriptId(
  options?: TransferStateOptions,
): string;

export declare function extractTransferState(
  html: string,
  options?: TransferStateOptions,
): TransferStateExtractResult;

export declare function angularTransferState(
  options?: AngularTransferStatePluginOptions,
): IsolationPlugin;
```

---

## 4. Minimal MVP Example (Vitest)

```typescript
import { describe, it, expect } from 'vitest';
import { createIsolationSuite, createCanary } from '@vandanasrenuse/angular-ssr-isolation-core';
import { angularTransferState } from '@vandanasrenuse/angular-ssr-isolation-angular';

describe('SSR User Isolation', () => {
  it('prevents cross-user HTML and TransferState leakage', async () => {
    const suite = createIsolationSuite({
      target: 'http://localhost:4000',
      concurrency: 6,
      plugins: [angularTransferState()],
    });

    const report = await suite.run('/dashboard', {
      users: [
        {
          id: 'user-a',
          headers: { Authorization: 'Bearer synthetic-token-a' },
          canaries: [createCanary('user-a-email')],
        },
        {
          id: 'user-b',
          headers: { Authorization: 'Bearer synthetic-token-b' },
          canaries: [createCanary('user-b-email')],
        },
      ],
      cacheCheck: { expectPrivate: true, verifyAnonymousFollowUp: true },
    });

    expect(report.passed).toBe(true);
    expect(report.findings).toEqual([]);
  });
});
```
