import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { join } from 'node:path';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
const angularApp = new AngularNodeAppEngine({
  allowedHosts: ['localhost:*', '127.0.0.1:*'],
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
  app.listen(port, (error) => {
    if (error) {
      throw error;
    }

    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

export const reqHandler = createNodeRequestHandler(app);
