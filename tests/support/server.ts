import { mkdtempSync, rmSync } from 'node:fs';
import { IncomingMessage, request as httpRequest, ServerResponse, type Server } from 'node:http';
import { Socket, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { vi } from 'vitest';
import { createApi, type Api, type ApiOptions } from '../../server/api';
import type { AccountSession } from '../../src/shared/compass-data';

/** The public origin the API is configured with in tests. */
export const ORIGIN = 'https://compass.example.test';
const HOST = 'compass.example.test';

/** Runs `use` in a fresh directory, removed afterwards. */
export async function withTempDirectory(use: (directory: string) => Promise<void>): Promise<void> {
  const directory = mkdtempSync(join(tmpdir(), 'life-compass-test-'));
  try {
    await use(directory);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

/** Runs `use` with a database file in a fresh directory, removed afterwards. */
export function withDatabaseFile(use: (filename: string) => Promise<void>): Promise<void> {
  return withTempDirectory((directory) => use(join(directory, 'account.sqlite')));
}

/** Runs `use` with an API over an in-memory database, served at ORIGIN unless `options` say otherwise. */
export async function withApi(
  use: (api: Api) => Promise<void>,
  options: Omit<ApiOptions, 'databaseFile'> = {},
): Promise<void> {
  const api = createApi({ databaseFile: ':memory:', appOrigin: ORIGIN, ...options });
  try {
    await use(api);
  } finally {
    api.close();
  }
}

export interface ApiRequestOptions {
  body?: unknown;
  /** Sent as is instead of `body`, for malformed or oversized payloads. */
  rawBody?: string | Buffer;
  cookie?: string;
  accountId?: number;
  /** The Origin header; `null` leaves it out. */
  origin?: string | null;
  contentType?: string;
  remoteAddress?: string;
  /** The X-Forwarded-For header a reverse proxy would add. */
  forwardedFor?: string;
}

/** Calls the API handler directly, the way Node's HTTP server would. */
export async function apiRequest(
  api: Pick<Api, 'handle'>,
  method: string,
  url: string,
  options: ApiRequestOptions = {},
) {
  const socket = new Socket();
  if (options.remoteAddress) Object.defineProperty(socket, 'remoteAddress', { value: options.remoteAddress });
  const req = new IncomingMessage(socket);
  req.url = url;
  req.method = method;
  req.headers = {
    host: HOST,
    origin: options.origin === null ? undefined : (options.origin ?? ORIGIN),
    cookie: options.cookie,
    'content-type': options.contentType ?? 'application/json',
    'x-life-compass-account': options.accountId?.toString(),
    'x-forwarded-for': options.forwardedFor,
  };
  const payload = options.rawBody ?? (options.body === undefined ? undefined : JSON.stringify(options.body));
  if (payload !== undefined) req.push(typeof payload === 'string' ? Buffer.from(payload) : payload);
  req.push(null);
  const res = new ServerResponse(req);
  const end = vi.spyOn(res, 'end');
  await api.handle(req, res);
  const rawCookie = res.getHeader('set-cookie') as string | undefined;
  const body = end.mock.calls[0]?.[0] as string | undefined;
  return {
    status: res.statusCode,
    headers: res.getHeaders(),
    rawCookie,
    cookie: rawCookie?.split(';')[0],
    body: body ? (JSON.parse(body) as unknown) : null,
  };
}

/** What later requests need to act as an account. */
export interface SignedIn {
  cookie: string | undefined;
  accountId: number;
}

/** The name accounts are made with in tests, unless a test gives another. */
export const TEST_NAME = 'Sam Rivers';

/** Signs up, with TEST_NAME unless `credentials` has a name, or signs in. */
export async function signIn(
  api: Api,
  route: 'signup' | 'login',
  credentials: { email: string; password: string; name?: string },
): Promise<SignedIn> {
  const body = route === 'signup' ? { name: TEST_NAME, ...credentials } : credentials;
  const response = await apiRequest(api, 'POST', `/api/${route}`, { body });
  if (response.status >= 300) throw new Error(`${route} failed with ${response.status}`);
  return { cookie: response.cookie, accountId: (response.body as AccountSession).accountId };
}

/** A raw HTTP request to a listening server; paths are sent exactly as given, without normalizing. */
export function httpGet(server: Server, path: string, method = 'GET') {
  const { port } = server.address() as AddressInfo;
  return new Promise<{ status: number; headers: Record<string, unknown>; body: string }>((resolve, reject) => {
    const req = httpRequest({ host: '127.0.0.1', port, path, method }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk: string) => (body += chunk));
      res.on('error', reject);
      res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body }));
    });
    req.on('error', reject);
    req.end();
  });
}
