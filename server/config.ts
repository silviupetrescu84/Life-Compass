import { fileURLToPath } from 'node:url';

export interface ServerConfig {
  /** The SQLite file holding accounts, sessions, and saved compasses. */
  readonly databaseFile: string;
  /** The public origin when served through a reverse proxy; otherwise requests must match their Host. */
  readonly appOrigin: string | undefined;
  readonly host: string;
  readonly port: number;
  /** How many reverse proxies in front of the server to trust for the client's address. */
  readonly trustedProxies: number;
}

export const DEFAULT_DATABASE_FILE = fileURLToPath(new URL('../data/life-compass.sqlite', import.meta.url));

/** The settings documented in the README, read from environment variables. */
export function readServerConfig(env: Readonly<Record<string, string | undefined>> = process.env): ServerConfig {
  return {
    databaseFile: env.LIFE_COMPASS_DB ?? DEFAULT_DATABASE_FILE,
    appOrigin: env.APP_ORIGIN,
    host: env.HOST ?? '127.0.0.1',
    port: Number(env.PORT ?? 4173),
    trustedProxies: readTrustedProxies(env.TRUST_PROXY),
  };
}

// A wrong value would silently weaken sign-in limits, so refuse to start instead.
function readTrustedProxies(value = '0'): number {
  const proxies = Number(value);
  if (value.trim() === '' || !Number.isInteger(proxies) || proxies < 0) {
    throw new Error(
      `TRUST_PROXY must be the number of reverse proxies in front of Life Compass, such as 1, not "${value}".`,
    );
  }
  return proxies;
}
