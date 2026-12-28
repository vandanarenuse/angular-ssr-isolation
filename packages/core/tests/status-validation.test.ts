import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import {
  createCanary,
  createIsolationSuite,
  evaluateResponse,
  handlerTarget,
  httpTarget,
} from '../src/index.js';

describe('HTTP Status-Code Validation (@vandanasrenuse/angular-ssr-isolation-core)', () => {
  describe('HTTP target status validation', () => {
    it('passes on default expected 200 and fails on unexpected 404, 500, and 302 (redirect: manual)', async () => {
      let currentStatus = 200;
      const canaryA = createCanary('alice');
      const canaryB = createCanary('bob');

      const srv = createServer((req, res) => {
        if (currentStatus === 302) {
          res.writeHead(302, { Location: '/login' });
          res.end();
          return;
        }
        const isA = (req.headers.authorization ?? '').includes('token-a');
        res.writeHead(currentStatus, { 'Content-Type': 'text/html' });
        res.end(`<html><body>${isA ? canaryA : canaryB}</body></html>`);
      });
      await new Promise<void>((r) => srv.listen(0, '127.0.0.1', () => r()));
      const port = (srv.address() as AddressInfo).port;

      try {
        const suite = createIsolationSuite({
          target: httpTarget(`http://127.0.0.1:${port}`, {
            redirect: 'manual',
          }),
          concurrency: 2,
          rounds: 1,
        });
        const users = [
          {
            id: 'user-a',
            headers: { Authorization: 'Bearer token-a' },
            canaries: [canaryA],
          },
          {
            id: 'user-b',
            headers: { Authorization: 'Bearer token-b' },
            canaries: [canaryB],
          },
        ];

        // 1. Default 200 passes
        currentStatus = 200;
        const okReport = await suite.run('/profile', { users });
        expect(okReport.passed).toBe(true);
        expect(okReport.findings).toEqual([]);

        // 2. Unexpected 404 fails
        currentStatus = 404;
        const notFoundReport = await suite.run('/profile', { users });
        expect(notFoundReport.passed).toBe(false);
        expect(
          notFoundReport.findings.every(
            (f) =>
              f.code === 'UNEXPECTED_HTTP_STATUS' &&
              f.details?.['actualStatus'] === 404 &&
              f.details?.['targetType'] === 'http',
          ),
        ).toBe(true);

        // 3. Unexpected 500 fails
        currentStatus = 500;
        const serverErrReport = await suite.run('/profile', { users });
        expect(serverErrReport.passed).toBe(false);
        expect(serverErrReport.findings[0]?.code).toBe('UNEXPECTED_HTTP_STATUS');
        expect(serverErrReport.findings[0]?.details?.['actualStatus']).toBe(
          500,
        );

        // 4. Unexpected 302 fails by default when redirect: 'manual'
        currentStatus = 302;
        const redirectReport = await suite.run('/profile', { users });
        expect(redirectReport.passed).toBe(false);
        expect(redirectReport.findings[0]?.code).toBe('UNEXPECTED_HTTP_STATUS');
        expect(redirectReport.findings[0]?.details?.['actualStatus']).toBe(302);

        // 5. Explicit expectedStatus: 302 passes
        const explicitRedirect = await suite.run('/profile', {
          users,
          expectedStatus: 302,
        });
        expect(explicitRedirect.passed).toBe(true);

        // 6. Explicit expectedStatus: 404 passes
        currentStatus = 404;
        const explicitNotFound = await suite.run('/profile', {
          users,
          expectedStatus: 404,
        });
        expect(explicitNotFound.passed).toBe(true);

        // 7. Multiple allowed statuses
        const multiStatus = await suite.run('/profile', {
          users,
          expectedStatus: [200, 404],
        });
        expect(multiStatus.passed).toBe(true);
      } finally {
        srv.closeAllConnections();
        await new Promise<void>((r) => srv.close(() => r()));
      }
    });

    it('rejects invalid expectedStatus configurations with RangeError', async () => {
      const suite = createIsolationSuite({
        target: handlerTarget(() => new Response('ok')),
      });
      const users = [{ id: 'u1', canaries: [createCanary('u1')] }];

      await expect(
        suite.run('/x', { users, expectedStatus: [] }),
      ).rejects.toThrow(RangeError);
      await expect(
        suite.run('/x', { users, expectedStatus: 99 }),
      ).rejects.toThrow(RangeError);
      await expect(
        suite.run('/x', { users, expectedStatus: 600 }),
      ).rejects.toThrow(RangeError);
      await expect(
        suite.run('/x', { users, expectedStatus: Number.NaN }),
      ).rejects.toThrow(RangeError);
      await expect(
        suite.run('/x', { users, expectedStatus: 200.5 }),
      ).rejects.toThrow(RangeError);
    });
  });

  describe('Handler target & missing status validation', () => {
    it('validates status on handlerTarget and handles missing status safely', async () => {
      const suite = createIsolationSuite({
        target: handlerTarget(() => new Response('err', { status: 500 })),
        concurrency: 1,
        rounds: 1,
      });
      const users = [{ id: 'u1', canaries: [createCanary('u1')] }];

      const failReport = await suite.run('/h', { users });
      expect(failReport.passed).toBe(false);
      expect(failReport.findings[0]?.code).toBe('UNEXPECTED_HTTP_STATUS');
      expect(failReport.findings[0]?.details?.['targetType']).toBe('handler');

      const passReport = await suite.run('/h', {
        users,
        expectedStatus: [200, 500],
      });
      expect(passReport.passed).toBe(true);

      // Direct evaluateResponse with missing/invalid status
      const missingStatusFindings = evaluateResponse(
        {
          route: '/missing',
          user: users[0]!,
          allUsers: users,
          response: {
            status: undefined as unknown as number,
            headers: new Headers(),
            body: 'ok',
          },
        },
        [],
      );
      expect(missingStatusFindings[0]?.code).toBe('UNEXPECTED_HTTP_STATUS');
      expect(missingStatusFindings[0]?.details?.['actualStatus']).toBeNull();
    });
  });

  describe('Regression: status validation + canary leakage together', () => {
    it('reports both UNEXPECTED_HTTP_STATUS and HTML_CANARY_LEAK without leaking raw secrets', async () => {
      const canaryA = createCanary('alice-reg');
      const canaryB = createCanary('bob-reg');

      const suite = createIsolationSuite({
        target: handlerTarget(
          () =>
            new Response(`<html><body>Error: ${canaryA}</body></html>`, {
              status: 500,
            }),
        ),
        concurrency: 2,
        rounds: 1,
      });

      const report = await suite.run('/error-leak', {
        users: [
          {
            id: 'user-a',
            headers: { Authorization: 'Bearer secret-a' },
            canaries: [canaryA],
          },
          {
            id: 'user-b',
            headers: { Authorization: 'Bearer secret-b' },
            canaries: [canaryB],
          },
        ],
      });

      expect(report.passed).toBe(false);
      expect(
        report.findings.some((f) => f.code === 'UNEXPECTED_HTTP_STATUS'),
      ).toBe(true);
      expect(
        report.findings.some(
          (f) =>
            f.code === 'HTML_CANARY_LEAK' &&
            f.violatedUserBoundary === 'user-a' &&
            f.observedInUser === 'user-b',
        ),
      ).toBe(true);
      const serialized = JSON.stringify(report);
      expect(serialized).not.toContain(canaryA);
      expect(serialized).not.toContain('secret-a');
    });
  });
});
