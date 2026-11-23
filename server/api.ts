import { timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { toDayCheckIn } from '../src/features/check-ins/check-ins.ts';
import { isDayKey } from '../src/shared/days.ts';
import { isValueId } from '../src/features/values/values.data.ts';
import { isPairKey, toConflict } from '../src/features/conflicts/conflicts.ts';
import { toDayActions } from '../src/features/values/done-actions.ts';
import { toNote } from '../src/features/values/values.notes.ts';
import {
  CHECK_INS_STORAGE_KEY,
  CONFLICTS_STORAGE_KEY,
  DONE_ACTIONS_STORAGE_KEY,
  ENTRY_KEYS,
  NOTES_STORAGE_KEY,
  SELECTION_KEYS,
  type CompassChanges,
  type EntryChanges,
  type EntryKey,
  type SelectionChanges,
} from '../src/shared/compass-data.ts';
import {
  isValidLoginPassword,
  isValidSignupPassword,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PASSWORD_REQUIREMENTS,
  toEmail,
} from '../src/shared/credentials.ts';
import { NAME_REQUIREMENTS, toName } from '../src/shared/profile.ts';
import { handleFriends, isFriendRoute } from './friends-api.ts';
import { REQUEST_FAILED_MESSAGE } from '../src/shared/errors.ts';
import { clientAddress } from './client-address.ts';
import type { ServerConfig } from './config.ts';
import { openDatabase, passwordDigest, SESSION_SECONDS } from './database.ts';
import { createRateLimiter, type RateLimit } from './rate-limit.ts';
import { parseJson, readJson, record, RequestError } from './request.ts';

const COOKIE_NAME = 'life_compass_session';
const MINUTE = 60_000;
/** Sign-up and sign-in attempts from one address, which slows anyone trying many accounts. */
export const ADDRESS_LIMIT: RateLimit = { maxAttempts: 15, windowMs: MINUTE };
/** Sign-in attempts for one email without success, from any address, which slows password guessing. */
export const ACCOUNT_LIMIT: RateLimit = { maxAttempts: 10, windowMs: 15 * MINUTE };

function selectionChanges(data: Record<string, unknown>): SelectionChanges {
  const changes: SelectionChanges = {};
  for (const key of SELECTION_KEYS) {
    const value = data[key];
    if (value === undefined) continue;
    if (value === null) {
      changes[key] = null;
      continue;
    }
    if (typeof value !== 'string') throw new RequestError(400, 'Invalid compass data.');
    const parsed = parseJson(value, 'Invalid compass data.');
    if (!Array.isArray(parsed) || !parsed.every((id) => typeof id === 'string')) {
      throw new RequestError(400, 'Invalid values selection.');
    }
    changes[key] = JSON.stringify([...new Set(parsed.filter(isValueId))]);
  }
  return changes;
}

/** Which entry IDs each collection allows, and how its entries are made valid. */
const ENTRY_RULES: Record<
  EntryKey,
  { isId: (id: string) => boolean; toEntry: (input: unknown, id: string) => unknown }
> = {
  [NOTES_STORAGE_KEY]: { isId: isValueId, toEntry: toNote },
  [CHECK_INS_STORAGE_KEY]: { isId: isDayKey, toEntry: toDayCheckIn },
  [DONE_ACTIONS_STORAGE_KEY]: { isId: isDayKey, toEntry: toDayActions },
  [CONFLICTS_STORAGE_KEY]: { isId: isPairKey, toEntry: toConflict },
};

/** Keeps the changes to allowed entries, each made valid; `null` removes an entry. */
function entryChanges(key: EntryKey, input: unknown): EntryChanges {
  const { clear, entries } = record(input);
  const { isId, toEntry } = ENTRY_RULES[key];
  return {
    clear: clear === true,
    entries: Object.fromEntries(
      Object.entries(record(entries))
        .filter(([id]) => isId(id))
        .map(([id, entry]) => [id, entry === null ? null : toEntry(entry, id)]),
    ),
  };
}

function sessionToken(req: IncomingMessage): string {
  const cookie = req.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(COOKIE_NAME + '='));
  const token = cookie?.slice(COOKIE_NAME.length + 1) ?? '';
  return /^[a-f0-9]{64}$/.test(token) ? token : '';
}

function sessionCookie(res: ServerResponse, token: string, secure: boolean): void {
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${token ? SESSION_SECONDS : 0}${secure ? '; Secure' : ''}`,
  );
}

function sendJson(res: ServerResponse, status: number, value: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(value));
}

export type Api = ReturnType<typeof createApi>;
/** The settings the API needs; only the database file is required. */
export type ApiOptions = Pick<ServerConfig, 'databaseFile'> &
  Partial<Pick<ServerConfig, 'appOrigin' | 'trustedProxies'>>;

/**
 * The account API, stored in `databaseFile` (or `:memory:`). Without `appOrigin`, writes must come from
 * the request's own host. With `trustedProxies`, sign-in limits use the address those proxies report.
 */
export function createApi({ databaseFile, appOrigin, trustedProxies = 0 }: ApiOptions) {
  const db = openDatabase(databaseFile);
  const addressAttempts = createRateLimiter(ADDRESS_LIMIT);
  const accountAttempts = createRateLimiter(ACCOUNT_LIMIT);

  function limitAddress(req: IncomingMessage): void {
    const address = clientAddress(req.socket.remoteAddress, req.headers['x-forwarded-for'], trustedProxies);
    if (!addressAttempts.tryAttempt(address)) throw new RequestError(429, 'Too many attempts. Try again in a minute.');
  }

  async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const route = `${req.method} ${req.url?.split('?')[0]}`;
    const origin = appOrigin ?? `http://${req.headers.host}`;
    const secure = origin.startsWith('https://');
    const token = sessionToken(req);
    function requireAccount(): number {
      const id = db.sessionAccountId(token);
      if (id === undefined || String(id) !== req.headers['x-life-compass-account']) {
        throw new RequestError(401, 'Your session ended. Reload to sign in again.');
      }
      return id;
    }

    try {
      if (req.method !== 'GET' && req.headers.origin !== origin) {
        throw new RequestError(403, 'This request must come from Life Compass.');
      }
      if (route === 'GET /api/session') {
        const id = db.sessionAccountId(token);
        sendJson(res, 200, id === undefined ? null : db.getAccount(id));
        return;
      }
      if (route === 'POST /api/signup' || route === 'POST /api/login') {
        const creating = route === 'POST /api/signup';
        limitAddress(req);
        const body = await readJson(req);
        const email = toEmail(body.email);
        const { password } = body;
        if (email === null) throw new RequestError(400, 'Enter a valid email address.');
        const name = creating ? toName(body.name) : '';
        if (name === null) throw new RequestError(400, NAME_REQUIREMENTS);
        if (
          typeof password !== 'string' ||
          !(creating ? isValidSignupPassword(password) : isValidLoginPassword(password))
        ) {
          throw new RequestError(
            400,
            creating
              ? PASSWORD_REQUIREMENTS
              : `Enter a password between ${PASSWORD_MIN_LENGTH} and ${PASSWORD_MAX_LENGTH} characters.`,
          );
        }

        let accountId: number;
        if (creating) {
          const id = await db.createAccount(email, password, name);
          if (id === undefined)
            throw new RequestError(409, 'An account already exists for this email. Sign in instead.');
          accountId = id;
        } else {
          // Counted before checking, so parallel guesses cannot slip past the limit. Unknown emails are
          // limited the same way, so the limit does not reveal which emails have accounts.
          if (!accountAttempts.tryAttempt(email)) {
            throw new RequestError(
              429,
              `Too many sign-in attempts for this email. Try again in ${ACCOUNT_LIMIT.windowMs / MINUTE} minutes.`,
            );
          }
          const credentials = db.findCredentials(email);
          const digest = await passwordDigest(password, credentials?.salt ?? Buffer.alloc(16));
          if (!credentials || !timingSafeEqual(digest, credentials.password_hash)) {
            throw new RequestError(401, 'Email or password is incorrect.');
          }
          accountAttempts.reset(email);
          accountId = credentials.id;
        }
        const nextToken = db.issueSession(accountId, token);
        sessionCookie(res, nextToken, secure);
        sendJson(res, creating ? 201 : 200, db.getAccount(accountId));
        return;
      }
      if (route === 'PUT /api/compass') {
        requireAccount();
        const body = await readJson(req);
        const changes: CompassChanges = selectionChanges(body);
        for (const key of ENTRY_KEYS) if (body[key] !== undefined) changes[key] = entryChanges(key, body[key]);
        // A concurrent logout may have revoked access while the request body was arriving.
        db.save(requireAccount(), changes);
        res.writeHead(204).end();
        return;
      }
      if (route === 'PUT /api/profile') {
        requireAccount();
        const name = toName((await readJson(req)).name);
        if (name === null) throw new RequestError(400, NAME_REQUIREMENTS);
        db.setName(requireAccount(), name);
        res.writeHead(204).end();
        return;
      }
      if (isFriendRoute(route)) {
        requireAccount();
        const body = req.method === 'GET' ? {} : await readJson(req);
        sendJson(res, 200, handleFriends(route, db.friends, requireAccount(), body));
        return;
      }
      if (route === 'POST /api/logout') {
        const id = db.sessionAccountId(token);
        if (id !== undefined && String(id) !== req.headers['x-life-compass-account']) {
          throw new RequestError(401, 'Your account changed in another tab. Reload this page.');
        }
        db.endSession(token);
        sessionCookie(res, '', secure);
        res.writeHead(204).end();
        return;
      }
      throw new RequestError(404, 'Page not found.');
    } catch (error) {
      req.resume();
      if (error instanceof RequestError) sendJson(res, error.status, { error: error.message });
      else {
        console.error(error);
        sendJson(res, 500, { error: REQUEST_FAILED_MESSAGE });
      }
    }
  }

  return { handle, close: db.close };
}
