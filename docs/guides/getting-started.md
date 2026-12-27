# Getting Started

This guide walks you through installing and running your first SSR isolation test with `@vandanasrenuse/angular-ssr-isolation-core` and `@vandanasrenuse/angular-ssr-isolation-angular`.

## Prerequisites

- **Node.js:** `>=22.12.0` (verified on `v22.22.3`)
- **Test Runner:** Vitest (`>=5.0.0`) or Node.js built-in `node:test`

## Installation (Workspace / Local)

> Note: These packages are not yet published to npm. In this monorepo, build them first with `npm run build`.

```bash
npm install --save-dev @vandanasrenuse/angular-ssr-isolation-core @vandanasrenuse/angular-ssr-isolation-angular
```

## Your First Isolation Test (Vitest)

```ts
import { describe, expect, it } from 'vitest';
import {
  createCanary,
  createIsolationSuite,
  httpTarget,
} from '@vandanasrenuse/angular-ssr-isolation-core';
import { angularTransferState } from '@vandanasrenuse/angular-ssr-isolation-angular';

describe('SSR Isolation', () => {
  it('keeps synthetic users isolated', async () => {
    const canaryA = createCanary('alice');
    const canaryB = createCanary('bob');

    const suite = createIsolationSuite({
      target: httpTarget('http://localhost:4000'),
      concurrency: 4,
      rounds: 2,
      plugins: [angularTransferState()],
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

    expect(report.passed).toBe(true);
    expect(report.findings).toEqual([]);
  });
});
```

## Reading the Report

- `report.passed`: `true` when zero `error`-severity findings occurred.
- `report.userResults`: Per-user `PASS` / `FAIL` summary and request counts.
- `report.findings`: List of violations (`HTML_CANARY_LEAK`, `TRANSFER_STATE_CANARY_LEAK`, `CACHE_CONTROL_UNSAFE`, `VARY_HEADER_MISSING`, `ANONYMOUS_SHARED_RESPONSE_LEAK`, `HTTP_REQUEST_ERROR`), with all secrets redacted to SHA-256 fingerprints.
