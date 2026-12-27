import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface MockSsrServerOptions {
  mode: 'isolated' | 'leaking';
  cacheMode?: 'private' | 'public-misconfigured';
  userACanary: string;
  userBCanary: string;
  transferStateMode?: 'valid' | 'missing' | 'malformed';
  leakOnlyInTransferState?: boolean;
  leakToAnonymous?: boolean;
}

export interface RunningMockServer {
  url: string;
  close(): Promise<void>;
}

function resolveUser(
  authHeader: string | undefined,
  cookieHeader: string | undefined,
): 'user-a' | 'user-b' | 'anonymous' {
  if (
    authHeader?.includes('synthetic-token-a') ||
    cookieHeader?.includes('sid=synthetic-a')
  ) {
    return 'user-a';
  }
  if (
    authHeader?.includes('synthetic-token-b') ||
    cookieHeader?.includes('sid=synthetic-b')
  ) {
    return 'user-b';
  }
  return 'anonymous';
}

export async function startMockSsrServer(
  options: MockSsrServerOptions,
): Promise<RunningMockServer> {
  const cacheMode = options.cacheMode ?? 'private';
  const tsMode = options.transferStateMode ?? 'valid';

  const server: Server = createServer((req, res) => {
    const user = resolveUser(req.headers.authorization, req.headers.cookie);

    let displayCanary = 'public-guest-view';
    let tsCanary = 'public-guest-view';

    if (user === 'user-a') {
      displayCanary = options.userACanary;
      tsCanary = options.userACanary;
    } else if (user === 'user-b') {
      if (options.mode === 'leaking') {
        // Deterministic leak: User B receives User A's canary
        displayCanary = options.leakOnlyInTransferState
          ? options.userBCanary
          : options.userACanary;
        tsCanary = options.userACanary;
      } else {
        displayCanary = options.userBCanary;
        tsCanary = options.userBCanary;
      }
    } else if (options.leakToAnonymous) {
      displayCanary = options.userACanary;
      tsCanary = options.userACanary;
    }

    let ngStateScript = '';
    if (tsMode === 'valid') {
      const payload = JSON.stringify({
        'ɵhttp-client|GET|/api/profile': {
          userId: user,
          marker: tsCanary,
        },
      });
      ngStateScript = `<script id="ng-state" type="application/json">${payload}</script>`;
    } else if (tsMode === 'malformed') {
      ngStateScript = `<script id="ng-state" type="application/json">{invalid-json</script>`;
    }

    const html = `<!doctype html>
<html lang="en">
  <head><title>Mock Angular SSR</title></head>
  <body>
    <app-root>
      <main data-user="${user}">
        <h1>Profile (${user})</h1>
        <p class="marker">${displayCanary}</p>
      </main>
    </app-root>
    ${ngStateScript}
  </body>
</html>`;

    if (cacheMode === 'public-misconfigured') {
      res.setHeader('Cache-Control', 'public, max-age=60');
    } else {
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('Vary', 'Cookie, Authorization');
    }

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.statusCode = 200;
    res.end(html);
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });

  const addr = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${addr.port}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}
