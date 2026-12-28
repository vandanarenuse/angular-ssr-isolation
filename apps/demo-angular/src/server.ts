import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import {
  createCanary,
  createIsolationSuite,
  formatIsolationReport,
  httpTarget,
  redactText,
} from '@vandanasrenuse/angular-ssr-isolation-core';
import { angularTransferState } from '@vandanasrenuse/angular-ssr-isolation-angular';
import express from 'express';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import type {
  DemoScenarioId,
  RunScenarioResponse,
} from './app/dashboard/dashboard.types.js';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
const angularApp = new AngularNodeAppEngine({
  allowedHosts: ['localhost:*', '127.0.0.1:*'],
});

const TRUSTED_HOST_RE = /^(localhost|127\.0\.0\.1)(:\d+)?$/i;

interface ScenarioConfig {
  title: string;
  description: string;
  expectedStatus: number;
  expectedKeys?: string[];
  userScopedKeys?: string[];
  leakMode?: 'leak-both' | 'leak-transfer-state-only';
  includeCacheCheck?: boolean;
}

const SCENARIO_ALLOWLIST: Record<DemoScenarioId, ScenarioConfig> = {
  isolated: {
    title: 'Isolated Multi-User SSR (Expected PASS)',
    description:
      'Runs concurrent User A & User B requests with expectedKeys, userScopedKeys, expectedStatus, cache headers, and anonymous follow-up.',
    expectedStatus: 200,
    expectedKeys: ['demoProfileState'],
    userScopedKeys: ['demoProfileState'],
    includeCacheCheck: true,
  },
  'leak-both': {
    title: 'Simulated Cross-User HTML & TransferState Leak (Synthetic FAIL)',
    description:
      'Simulates a server-side state bug via X-Demo-Leak-Mode: leak-both where User A canary leaks into User B HTML and ng-state.',
    expectedStatus: 200,
    expectedKeys: ['demoProfileState'],
    userScopedKeys: ['demoProfileState'],
    leakMode: 'leak-both',
  },
  'leak-transfer-state-only': {
    title: 'Simulated User-Scoped TransferState Leak (Synthetic FAIL)',
    description:
      'Simulates a leak only inside ng-state (X-Demo-Leak-Mode: leak-transfer-state-only), detected via userScopedKeys without duplicate HTML alerts.',
    expectedStatus: 200,
    expectedKeys: ['demoProfileState'],
    userScopedKeys: ['demoProfileState'],
    leakMode: 'leak-transfer-state-only',
  },
  'missing-expected-key': {
    title: 'Missing Expected TransferState Key (Synthetic FAIL)',
    description:
      'Configures expectedKeys with a non-existent key ("missingDemoKey") to demonstrate TRANSFER_STATE_KEY_MISSING detection.',
    expectedStatus: 200,
    expectedKeys: ['demoProfileState', 'missingDemoKey'],
    userScopedKeys: ['demoProfileState'],
  },
  'unexpected-status': {
    title: 'Unexpected HTTP Status Validation (Synthetic FAIL)',
    description:
      'Expects HTTP 201 against /profile (which returns HTTP 200) to demonstrate UNEXPECTED_HTTP_STATUS detection.',
    expectedStatus: 201,
    expectedKeys: ['demoProfileState'],
  },
};

let activePort = Number(process.env['PORT'] || 4000);

app.use('/api/demo', express.json({ limit: '4kb' }));

app.post('/api/demo/run-scenario', async (req, res) => {
  if (process.env['NODE_ENV'] === 'production') {
    res.status(403).json({
      error: 'Demo scenario API is disabled in production mode.',
    });
    return;
  }

  const host = req.headers.host ?? '';
  if (!TRUSTED_HOST_RE.test(host)) {
    res.status(400).json({ error: 'Untrusted Host header.' });
    return;
  }

  const secFetchSite = req.headers['sec-fetch-site'];
  if (secFetchSite === 'cross-site') {
    res.status(403).json({ error: 'Cross-site requests are rejected.' });
    return;
  }

  const origin = req.headers.origin;
  if (origin !== undefined && origin.toLowerCase() !== `http://${host.toLowerCase()}`) {
    res.status(403).json({ error: 'Cross-origin requests are rejected.' });
    return;
  }

  if (!req.is('application/json')) {
    res.status(415).json({ error: 'Content-Type must be application/json.' });
    return;
  }

  const body = req.body as Record<string, unknown> | undefined;
  const scenarioId =
    body && typeof body['scenarioId'] === 'string' ? body['scenarioId'] : '';

  if (!Object.hasOwn(SCENARIO_ALLOWLIST, scenarioId)) {
    res.status(400).json({ error: 'Unknown or missing scenarioId.' });
    return;
  }

  const typedScenarioId = scenarioId as DemoScenarioId;
  const config = SCENARIO_ALLOWLIST[typedScenarioId];
  const canaryA = createCanary('demo-alice');
  const canaryB = createCanary('demo-bob');

  try {
    const targetUrl = `http://127.0.0.1:${activePort}`;
    const leakHeader: Record<string, string> = config.leakMode
      ? { 'X-Demo-Leak-Mode': config.leakMode }
      : {};

    // Prime User A's synthetic leak state deterministically before concurrent rounds
    // so User B never races ahead of User A on round 1.
    if (config.leakMode) {
      await fetch(`${targetUrl}/profile`, {
        headers: {
          Authorization: 'Bearer synthetic-token-a',
          'X-Demo-Canary': canaryA,
          ...leakHeader,
        },
        signal: AbortSignal.timeout(5000),
      });
    }

    const suite = createIsolationSuite({
      target: httpTarget(targetUrl, { timeoutMs: 5000 }),
      concurrency: 2,
      rounds: 1,
      plugins: [
        angularTransferState({
          expectedKeys: config.expectedKeys,
          userScopedKeys: config.userScopedKeys,
        }),
      ],
    });

    const report = await suite.run('/profile', {
      expectedStatus: config.expectedStatus,
      users: [
        {
          id: 'user-a',
          headers: {
            Authorization: 'Bearer synthetic-token-a',
            'X-Demo-Canary': canaryA,
            ...leakHeader,
          },
          canaries: [canaryA],
        },
        {
          id: 'user-b',
          headers: {
            Authorization: 'Bearer synthetic-token-b',
            'X-Demo-Canary': canaryB,
            ...leakHeader,
          },
          canaries: [canaryB],
        },
      ],
      ...(config.includeCacheCheck
        ? {
            cacheCheck: {
              expectPrivate: true,
              expectedVary: ['Cookie', 'Authorization'],
              verifyAnonymousFollowUp: true,
            },
          }
        : {}),
    });

    const payload: RunScenarioResponse = {
      scenarioId: typedScenarioId,
      title: config.title,
      description: config.description,
      syntheticDemo: true,
      report: {
        passed: report.passed,
        route: report.route,
        totalRequests: report.totalRequests,
        userResults: report.userResults,
        findings: report.findings,
        disclaimer: report.disclaimer,
      },
      formattedReport: formatIsolationReport(report),
    };

    res.status(200).json(payload);
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    const safeMsg = redactText(rawMsg, [
      canaryA,
      canaryB,
      'synthetic-token-a',
      'synthetic-token-b',
    ]);
    res.status(500).json({
      error: `Scenario execution failed: ${safeMsg}`,
    });
  }
});

/**
 * Serve static files from /browser
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

/**
 * Handle all other requests by rendering the Angular application.
 * Sets synthetic Cache-Control & Vary headers (with an explicit test-only unsafe mode).
 */
app.use((req, res, next) => {
  const cacheMode = req.headers['x-demo-cache-mode'];
  const isAuthenticated = Boolean(
    req.headers['authorization'] || req.headers['cookie'],
  );

  angularApp
    .handle(req)
    .then(async (response) => {
      if (!response) {
        return next();
      }

      const headers = new Headers(response.headers);
      if (cacheMode === 'unsafe-public') {
        headers.set('Cache-Control', 'public, max-age=60');
        headers.delete('Vary');
      } else if (isAuthenticated) {
        headers.set('Cache-Control', 'private, no-store');
        headers.set('Vary', 'Cookie, Authorization, X-Demo-Canary, X-Demo-Leak-Mode');
      } else {
        headers.set('Cache-Control', 'public, max-age=60');
      }

      const wrapped = new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });

      return writeResponseToNodeResponse(wrapped, res);
    })
    .catch(next);
});

if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = process.env['PORT'] || 4000;
  const server = app.listen(port, (error) => {
    if (error) {
      throw error;
    }
    const addr = server.address() as AddressInfo | null;
    if (addr && typeof addr.port === 'number') {
      activePort = addr.port;
    }
    console.log(`Node Express server listening on http://localhost:${activePort}`);
  });
}

export const reqHandler = createNodeRequestHandler(app);
