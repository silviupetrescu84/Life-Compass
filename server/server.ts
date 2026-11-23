import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type RequestListener, type Server, type ServerResponse } from 'node:http';
import { createApi, type Api } from './api.ts';
import type { ServerConfig } from './config.ts';

/** Where `npm run build` writes the app. */
export const DIST_DIRECTORY = new URL('../dist/', import.meta.url);
// Only the hashed files Vite emits are served, so nothing else on disk can be reached.
const ASSET_PATH = /^\/assets\/[\w-]+\.(js|css)$/;

export function readIndex(dist: URL): Promise<Buffer> {
  return readFile(new URL('index.html', dist)).catch(() => {
    throw new Error('Build Life Compass with npm run build before starting the server.');
  });
}

/** Sends `/api/` requests to the API and serves the built app for everything else. */
export function createRequestListener(api: Pick<Api, 'handle'>, dist: URL, index: Buffer): RequestListener {
  async function handleRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const path = req.url?.split('?')[0] ?? '';
    if (path.startsWith('/api/')) {
      await api.handle(req, res);
      return;
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.method === 'GET' || req.method === 'HEAD') {
      if (path === '/' || path === '/index.html') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' }).end(index);
        return;
      }
      const asset = ASSET_PATH.exec(path);
      if (asset) {
        const file = await readFile(new URL(path.slice(1), dist)).catch(() => undefined);
        if (file) {
          const contentType = asset[1] === 'js' ? 'text/javascript' : 'text/css';
          res
            .writeHead(200, { 'Content-Type': contentType, 'Cache-Control': 'public, max-age=31536000, immutable' })
            .end(file);
          return;
        }
      }
    }
    res.writeHead(404).end('Page not found.');
  }

  return (req, res) => {
    handleRequest(req, res).catch((error: unknown) => {
      console.error(error);
      if (res.headersSent) res.destroy();
      else res.writeHead(500).end('Life Compass could not complete the request.');
    });
  };
}

/** Serves the built app and the API, resolving once the server is listening. */
export async function startServer(config: ServerConfig, dist: URL = DIST_DIRECTORY): Promise<Server> {
  const index = await readIndex(dist);
  const api = createApi(config);
  const server = createServer(createRequestListener(api, dist, index));
  server.once('close', api.close);
  try {
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(config.port, config.host, resolve);
    });
  } catch (error) {
    api.close();
    throw error;
  }
  return server;
}
