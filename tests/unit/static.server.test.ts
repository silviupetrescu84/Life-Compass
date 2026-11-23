import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createServer, IncomingMessage, ServerResponse, type RequestListener, type Server } from 'node:http';
import { Socket } from 'node:net';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test, vi } from 'vitest';
import { DEFAULT_DATABASE_FILE, readServerConfig, type ServerConfig } from '../../server/config';
import { createRequestListener, DIST_DIRECTORY, startServer } from '../../server/server';
import { httpGet, withTempDirectory } from '../support/server';

const INDEX = '<!doctype html><title>Life Compass</title>';

/** A built app in `directory`: the page, one script and stylesheet, and a file that must never be served. */
function writeBuild(directory: string): URL {
  mkdirSync(join(directory, 'dist', 'assets'), { recursive: true });
  writeFileSync(join(directory, 'dist', 'index.html'), INDEX);
  writeFileSync(join(directory, 'dist', 'assets', 'index-abc_1.js'), 'console.log("app")');
  writeFileSync(join(directory, 'dist', 'assets', 'index-abc_1.css'), 'body{}');
  writeFileSync(join(directory, 'dist', 'assets', 'notes.txt'), 'private');
  writeFileSync(join(directory, 'secret.js'), 'private');
  return pathToFileURL(join(directory, 'dist') + '/');
}

const configFor = (directory: string): ServerConfig => ({
  databaseFile: join(directory, 'data', 'account.sqlite'),
  appOrigin: undefined,
  host: '127.0.0.1',
  port: 0,
  trustedProxies: 0,
});

/** Runs `use` with a server listening on a free port, closed afterwards. */
async function withServer(listener: RequestListener, use: (server: Server) => Promise<void>): Promise<void> {
  const server = createServer(listener);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    await use(server);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('configuration comes from the documented environment variables, with local defaults', () => {
  expect(readServerConfig({})).toEqual({
    databaseFile: DEFAULT_DATABASE_FILE,
    appOrigin: undefined,
    host: '127.0.0.1',
    port: 4173,
    trustedProxies: 0,
  });
  expect(DEFAULT_DATABASE_FILE).toBe(join(process.cwd(), 'data', 'life-compass.sqlite'));
  expect(
    readServerConfig({
      LIFE_COMPASS_DB: '/srv/compass.sqlite',
      APP_ORIGIN: 'https://compass.example.com',
      HOST: '0.0.0.0',
      PORT: '8080',
      TRUST_PROXY: '2',
    }),
  ).toEqual({
    databaseFile: '/srv/compass.sqlite',
    appOrigin: 'https://compass.example.com',
    host: '0.0.0.0',
    port: 8080,
    trustedProxies: 2,
  });
  expect(DIST_DIRECTORY.href).toBe(pathToFileURL(join(process.cwd(), 'dist') + '/').href);
});

test('an invalid TRUST_PROXY stops the server from starting, rather than weakening sign-in limits', () => {
  expect(readServerConfig({ TRUST_PROXY: ' 1 ' }).trustedProxies).toBe(1);
  for (const value of ['', ' ', 'true', 'yes', '-1', '1.5', 'NaN', '10.0.0.1']) {
    expect(() => readServerConfig({ TRUST_PROXY: value }), JSON.stringify(value)).toThrow(
      `TRUST_PROXY must be the number of reverse proxies in front of Life Compass, such as 1, not "${value}".`,
    );
  }
});

test('serves the page and built assets, and nothing else on disk', () =>
  withTempDirectory(async (directory) => {
    const server = await startServer(configFor(directory), writeBuild(directory));
    try {
      for (const path of ['/', '/index.html', '/?from=test']) {
        const page = await httpGet(server, path);
        expect(page, path).toMatchObject({ status: 200, body: INDEX });
        expect(page.headers).toMatchObject({
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'no-cache',
          'x-content-type-options': 'nosniff',
        });
      }
      const head = await httpGet(server, '/', 'HEAD');
      expect(head).toMatchObject({ status: 200, body: '' });

      const script = await httpGet(server, '/assets/index-abc_1.js');
      expect(script).toMatchObject({ status: 200, body: 'console.log("app")' });
      expect(script.headers).toMatchObject({
        'content-type': 'text/javascript',
        'cache-control': 'public, max-age=31536000, immutable',
      });
      const style = await httpGet(server, '/assets/index-abc_1.css');
      expect(style).toMatchObject({ status: 200, body: 'body{}', headers: { 'content-type': 'text/css' } });

      for (const path of [
        '/assets/missing.js',
        '/assets/notes.txt',
        '/assets/../secret.js',
        '/assets/%2e%2e/secret.js',
        '/assets/sub/index-abc_1.js',
        '/secret.js',
        '/dist/index.html',
      ]) {
        const response = await httpGet(server, path);
        expect(response, path).toMatchObject({ status: 404, body: 'Page not found.' });
        expect(response.headers['x-content-type-options']).toBe('nosniff');
      }
      expect(await httpGet(server, '/', 'POST'), 'only reads are served').toMatchObject({ status: 404 });
      expect(await httpGet(server, '/assets/index-abc_1.js', 'DELETE')).toMatchObject({ status: 404 });
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  }));

test('API requests reach the account API, stored in the configured database', () =>
  withTempDirectory(async (directory) => {
    const config = configFor(directory);
    const server = await startServer(config, writeBuild(directory));
    try {
      const session = await httpGet(server, '/api/session?from=test');
      expect(session).toMatchObject({ status: 200, body: 'null' });
      expect(session.headers).toMatchObject({ 'content-type': 'application/json; charset=utf-8' });
      expect(existsSync(config.databaseFile)).toBe(true);
      expect(await httpGet(server, '/api/missing')).toMatchObject({ status: 404 });
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  }));

test('refuses to start without a build, before opening the database', () =>
  withTempDirectory(async (directory) => {
    const config = configFor(directory);
    await expect(startServer(config, pathToFileURL(join(directory, 'missing') + '/'))).rejects.toThrow(
      'Build Life Compass with npm run build before starting the server.',
    );
    expect(existsSync(config.databaseFile)).toBe(false);
  }));

test('reports a port that is already in use', () =>
  withTempDirectory(async (directory) => {
    const dist = writeBuild(directory);
    const first = await startServer(configFor(directory), dist);
    try {
      const { port } = first.address() as { port: number };
      await expect(startServer({ ...configFor(directory), port }, dist)).rejects.toThrow('EADDRINUSE');
    } finally {
      await new Promise((resolve) => first.close(resolve));
    }
  }));

test('unexpected failures are logged, answered with an error, or end a response already started', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const failing = { handle: () => Promise.reject(new Error('API failed')) };
  await withServer(createRequestListener(failing, DIST_DIRECTORY, Buffer.from(INDEX)), async (server) => {
    expect(await httpGet(server, '/api/session')).toMatchObject({
      status: 500,
      body: 'Life Compass could not complete the request.',
    });
  });
  expect(log).toHaveBeenCalledWith(new Error('API failed'));

  const halfway = {
    handle: async (_req: IncomingMessage, res: ServerResponse) => {
      res.writeHead(200).write('partial');
      await Promise.resolve();
      throw new Error('Failed mid-response');
    },
  };
  await withServer(createRequestListener(halfway, DIST_DIRECTORY, Buffer.from(INDEX)), async (server) => {
    await expect(httpGet(server, '/api/session')).rejects.toThrow();
  });
  expect(log).toHaveBeenCalledWith(new Error('Failed mid-response'));
});

test('a request without a URL, which Node never sends but its types allow, is not found', async () => {
  const api = { handle: vi.fn(() => Promise.resolve()) };
  const req = new IncomingMessage(new Socket());
  req.url = undefined;
  const res = new ServerResponse(req);
  const end = vi.spyOn(res, 'end');
  createRequestListener(api, DIST_DIRECTORY, Buffer.from(INDEX))(req, res);
  await vi.waitFor(() => expect(end).toHaveBeenCalledWith('Page not found.'));
  expect(res.statusCode).toBe(404);
  expect(api.handle).not.toHaveBeenCalled();
});
