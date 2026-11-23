import { afterEach, expect, test, vi } from 'vitest';
import { ACCOUNT_LIMIT, ADDRESS_LIMIT, createApi } from '../../server/api';
import { openDatabase, SESSION_SECONDS } from '../../server/database';
import {
  CORE_STORAGE_KEY,
  NOTES_STORAGE_KEY,
  SELECTION_STORAGE_KEY,
  type AccountSession,
} from '../../src/shared/compass-data';
import {
  EMAIL_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PASSWORD_REQUIREMENTS,
} from '../../src/shared/credentials';
import { INVALID_SIGNUP_PASSWORDS, note, SIX_VALUE_IDS } from '../support/fixtures';
import { apiRequest, ORIGIN, signIn, withApi, withDatabaseFile } from '../support/server';

const first = { email: 'First@example.test', password: 'Compass!', name: 'First Person' };
const second = { email: 'second@example.test', password: 'Another password!', name: 'Second Person' };
const loveNote = note({
  definition: 'Keeping small promises',
  reflection: 'Listen first.',
  principles: ['Make time to talk'],
});
const selected = JSON.stringify(SIX_VALUE_IDS);
const badEmail = { email: 'not an email', password: first.password };

// Each sign-in attempt runs the deliberately slow password hash, so tests that reach the real
// per-email limit get more time than the default five seconds.
const manyHashes = { timeout: 60_000 };

afterEach(() => {
  vi.useRealTimers();
});

test('rejects invalid signup passwords and accepts a password saved before the new requirements', () =>
  withDatabaseFile(async (filename) => {
    const legacy = { email: 'legacy@example.test', password: 'old password' };
    const db = openDatabase(filename);
    const api = createApi({ databaseFile: filename, appOrigin: ORIGIN });
    try {
      await db.createAccount(legacy.email, legacy.password, '');
      for (const password of INVALID_SIGNUP_PASSWORDS) {
        const response = await apiRequest(api, 'POST', '/api/signup', { body: { ...first, password } });
        expect(response.status).toBe(400);
        expect(response.body).toEqual({ error: PASSWORD_REQUIREMENTS });
      }
      expect((await apiRequest(api, 'POST', '/api/login', { body: legacy })).status).toBe(200);
    } finally {
      api.close();
      db.close();
    }
  }));

test('rejects sign-in details outside the shared email and password limits before checking them', () =>
  withApi(async (api) => {
    const lengthError = {
      error: `Enter a password between ${PASSWORD_MIN_LENGTH} and ${PASSWORD_MAX_LENGTH} characters.`,
    };
    for (const password of ['x'.repeat(PASSWORD_MIN_LENGTH - 1), 'x'.repeat(PASSWORD_MAX_LENGTH + 1)]) {
      const response = await apiRequest(api, 'POST', '/api/login', { body: { ...first, password } });
      expect(response).toMatchObject({ status: 400, body: lengthError });
    }
    const longEmail = 'a'.repeat(EMAIL_MAX_LENGTH - '@example.test'.length + 1) + '@example.test';
    for (const email of [longEmail, 'no-at-sign.example.test', 42]) {
      const response = await apiRequest(api, 'POST', '/api/login', { body: { ...first, email } });
      expect(response.body, String(email)).toEqual({ error: 'Enter a valid email address.' });
    }
    const missingPassword = await apiRequest(api, 'POST', '/api/signup', {
      body: { email: first.email, name: first.name },
    });
    expect(missingPassword.body).toEqual({ error: PASSWORD_REQUIREMENTS });
    const atLimit = longEmail.slice(1);
    const response = await apiRequest(api, 'POST', '/api/login', { body: { ...first, email: atLimit } });
    expect(response, 'an address at the limit is checked, and has no account').toMatchObject({
      status: 401,
      body: { error: 'Email or password is incorrect.' },
    });
  }));

test('requires authentication, scopes saved data to its account, and revokes the session on logout', () =>
  withDatabaseFile(async (filename) => {
    let api = createApi({ databaseFile: filename, appOrigin: ORIGIN });
    try {
      expect((await apiRequest(api, 'GET', '/api/session')).body).toBeNull();
      expect((await apiRequest(api, 'PUT', '/api/compass', { body: {} })).status).toBe(401);

      const selection = { [SELECTION_STORAGE_KEY]: selected, [CORE_STORAGE_KEY]: selected };
      const signedUp = await apiRequest(api, 'POST', '/api/signup', { body: { ...first, data: selection } });
      expect(signedUp.status).toBe(201);
      expect(signedUp.body).toMatchObject({ data: {} });
      expect(signedUp.rawCookie).toContain('HttpOnly; SameSite=Lax');
      expect(signedUp.rawCookie).toContain('; Secure');
      const firstSession = { cookie: signedUp.cookie, accountId: (signedUp.body as AccountSession).accountId };
      expect((signedUp.body as AccountSession).email).toBe(first.email.toLowerCase());
      expect(
        (await apiRequest(api, 'POST', '/api/login', { body: { ...first, password: 'wrong password' } })).status,
      ).toBe(401);
      expect((await apiRequest(api, 'POST', '/api/signup', { body: first })).status).toBe(409);
      const another = await apiRequest(api, 'POST', '/api/signup', { body: second });
      const secondSession = { cookie: another.cookie, accountId: (another.body as AccountSession).accountId };
      expect(another.status).toBe(201);

      const update = { ...selection, [NOTES_STORAGE_KEY]: { entries: { love: loveNote } } };
      expect(
        (
          await apiRequest(api, 'PUT', '/api/compass', {
            ...firstSession,
            accountId: secondSession.accountId,
            body: update,
          })
        ).status,
      ).toBe(401);
      expect(
        (
          await apiRequest(api, 'PUT', '/api/compass', {
            ...firstSession,
            origin: 'https://different.example.test',
            body: update,
          })
        ).status,
      ).toBe(403);
      expect((await apiRequest(api, 'PUT', '/api/compass', { ...firstSession, body: update })).status).toBe(204);
      expect(
        (
          await apiRequest(api, 'PUT', '/api/compass', {
            ...firstSession,
            body: { [NOTES_STORAGE_KEY]: { entries: { trust: { ...loveNote, definition: 'Being reliable' } } } },
          })
        ).status,
      ).toBe(204);
      expect((await apiRequest(api, 'GET', '/api/session', secondSession)).body).toMatchObject({ data: {} });

      api.close();
      api = createApi({ databaseFile: filename, appOrigin: ORIGIN });
      const restored = (await apiRequest(api, 'GET', '/api/session', firstSession)).body as AccountSession;
      expect(restored.data[SELECTION_STORAGE_KEY]).toBe(selected);
      expect(restored.data[CORE_STORAGE_KEY]).toBe(selected);
      expect(JSON.parse(restored.data[NOTES_STORAGE_KEY]!)).toEqual({
        love: loveNote,
        trust: { ...loveNote, definition: 'Being reliable' },
      });

      const logout = await apiRequest(api, 'POST', '/api/logout', firstSession);
      expect(logout.status).toBe(204);
      expect(logout.rawCookie).toContain('Max-Age=0');
      expect((await apiRequest(api, 'GET', '/api/session', firstSession)).body).toBeNull();
      expect((await apiRequest(api, 'PUT', '/api/compass', { ...firstSession, body: update })).status).toBe(401);

      const login = await apiRequest(api, 'POST', '/api/login', { body: first });
      expect(login.status).toBe(200);
      expect(login.body).toEqual(restored);
      const loginSession = { ...firstSession, cookie: login.cookie };
      expect(
        (
          await apiRequest(api, 'PUT', '/api/compass', {
            ...loginSession,
            body: { [NOTES_STORAGE_KEY]: { entries: { trust: null } } },
          })
        ).status,
      ).toBe(204);
      const afterDeletion = (await apiRequest(api, 'GET', '/api/session', loginSession)).body as AccountSession;
      expect(JSON.parse(afterDeletion.data[NOTES_STORAGE_KEY]!)).toEqual({ love: loveNote });

      expect(
        (
          await apiRequest(api, 'PUT', '/api/compass', {
            ...loginSession,
            body: {
              [SELECTION_STORAGE_KEY]: null,
              [CORE_STORAGE_KEY]: null,
              [NOTES_STORAGE_KEY]: { clear: true, entries: {} },
            },
          })
        ).status,
      ).toBe(204);
      expect((await apiRequest(api, 'GET', '/api/session', loginSession)).body).toMatchObject({ data: {} });
    } finally {
      api.close();
    }
  }));

test('sign-in limits default to 15 attempts a minute per address and 10 per 15 minutes per email', () => {
  expect(ADDRESS_LIMIT).toStrictEqual({ maxAttempts: 15, windowMs: 60_000 });
  expect(ACCOUNT_LIMIT).toStrictEqual({ maxAttempts: 10, windowMs: 15 * 60_000 });
});

test('sign-in attempts are limited per address for a minute', () =>
  withApi(async (api) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const attempt = (remoteAddress?: string, forwardedFor?: string) =>
      apiRequest(api, 'POST', '/api/login', { body: badEmail, remoteAddress, forwardedFor }).then(
        ({ status }) => status,
      );
    for (let count = 0; count < ADDRESS_LIMIT.maxAttempts; count++) expect(await attempt('192.0.2.1')).toBe(400);
    expect(await apiRequest(api, 'POST', '/api/signup', { body: badEmail, remoteAddress: '192.0.2.1' })).toMatchObject({
      status: 429,
      body: { error: 'Too many attempts. Try again in a minute.' },
    });
    expect(await attempt('192.0.2.1', '203.0.113.9'), 'forwarded addresses are ignored without TRUST_PROXY').toBe(429);
    expect(await attempt('192.0.2.2'), 'other addresses are unaffected').toBe(400);
    expect(await attempt(), 'a socket without an address has its own limit').toBe(400);
    vi.advanceTimersByTime(ADDRESS_LIMIT.windowMs);
    expect(await attempt('192.0.2.1'), 'the limit lifts after a minute').toBe(400);
  }));

test('behind a trusted proxy, each person gets their own limit, and forged addresses do not help', () =>
  withApi(
    async (api) => {
      const proxy = '10.0.0.2';
      const attempt = (forwardedFor?: string) =>
        apiRequest(api, 'POST', '/api/login', { body: badEmail, remoteAddress: proxy, forwardedFor }).then(
          ({ status }) => status,
        );
      for (let count = 0; count < ADDRESS_LIMIT.maxAttempts; count++) expect(await attempt('203.0.113.9')).toBe(400);
      expect(await attempt('203.0.113.9')).toBe(429);
      expect(await attempt('198.51.100.7, 203.0.113.9'), 'a forged first entry is not the client').toBe(429);
      expect(await attempt('198.51.100.7'), 'someone else behind the same proxy').toBe(400);
      expect(await attempt(), 'requests that skip the proxy are limited by their own address').toBe(400);
    },
    { trustedProxies: 1 },
  ));

test('sign-in attempts for one email are limited from every address, until one succeeds', manyHashes, () =>
  withApi(async (api) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    await signIn(api, 'signup', first);
    let address = 0;
    /** Each attempt comes from a new address, like a guesser spreading out to avoid the address limit. */
    const login = (credentials: { email: string; password: string }) =>
      apiRequest(api, 'POST', '/api/login', { body: credentials, remoteAddress: `192.0.2.${++address}` });
    const wrong = { ...first, password: 'Wrong password!' };
    const tooMany = {
      status: 429,
      body: { error: 'Too many sign-in attempts for this email. Try again in 15 minutes.' },
    };

    for (let count = 1; count < ACCOUNT_LIMIT.maxAttempts; count++) expect((await login(wrong)).status).toBe(401);
    expect((await login(first)).status, 'signing in resets the count').toBe(200);
    for (let count = 0; count < ACCOUNT_LIMIT.maxAttempts; count++) expect((await login(wrong)).status).toBe(401);
    expect(await login(first), 'even the right password waits').toMatchObject(tooMany);
    expect(await login({ ...first, email: 'FIRST@example.test ' }), 'however the email is written').toMatchObject(
      tooMany,
    );
    expect((await login(second)).status, 'other emails are unaffected').toBe(401);

    vi.advanceTimersByTime(ACCOUNT_LIMIT.windowMs);
    expect((await login(first)).status, 'the limit lifts after 15 minutes').toBe(200);
  }),
);

test('emails without an account are limited the same way, so the limit reveals nothing', manyHashes, () =>
  withApi(async (api) => {
    const nobody = { email: 'nobody@example.test', password: 'Any password!' };
    let address = 0;
    const login = () =>
      apiRequest(api, 'POST', '/api/login', { body: nobody, remoteAddress: `192.0.2.${++address}` }).then(
        ({ status }) => status,
      );
    for (let count = 0; count < ACCOUNT_LIMIT.maxAttempts; count++) expect(await login()).toBe(401);
    expect(await login()).toBe(429);
  }),
);

test('sessions last 30 days, and signing in again replaces the session the browser had', () =>
  withApi(async (api) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const session = (signedIn: { cookie: string | undefined }) =>
      apiRequest(api, 'GET', '/api/session', signedIn).then(({ body }) => body as AccountSession | null);
    const signedUp = await signIn(api, 'signup', first);
    const again = await apiRequest(api, 'POST', '/api/login', { body: first, cookie: signedUp.cookie });
    expect(again.cookie).not.toBe(signedUp.cookie);
    expect(await session(signedUp), 'the previous session is revoked').toBeNull();
    expect((await session({ cookie: again.cookie }))?.email).toBe(first.email.toLowerCase());
    expect(again.rawCookie).toContain(`Max-Age=${SESSION_SECONDS}`);

    vi.advanceTimersByTime(SESSION_SECONDS * 1000 - 1);
    expect(await session({ cookie: again.cookie }), 'still signed in just before expiry').not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(await session({ cookie: again.cookie }), 'expired').toBeNull();
  }));

test('malformed session cookies are ignored, and other cookies do not interfere', () =>
  withApi(async (api) => {
    const { cookie } = await signIn(api, 'signup', first);
    const token = cookie?.split('=')[1] ?? '';
    const session = (header: string) =>
      apiRequest(api, 'GET', '/api/session', { cookie: header }).then(({ body }) => body);
    expect(await session(`theme=dark; ${cookie}; lang=en`)).toMatchObject({ email: first.email.toLowerCase() });
    for (const header of [`life_compass_session=${token.toUpperCase()}`, `${cookie}0`, `x${cookie}`, 'theme=dark']) {
      expect(await session(header), header).toBeNull();
    }
  }));

test('logging out needs the account the page was loaded for, and works without a session', () =>
  withApi(async (api) => {
    const person = await signIn(api, 'signup', first);
    const otherTab = await apiRequest(api, 'POST', '/api/logout', { ...person, accountId: person.accountId + 1 });
    expect(otherTab).toMatchObject({
      status: 401,
      body: { error: 'Your account changed in another tab. Reload this page.' },
    });
    expect((await apiRequest(api, 'GET', '/api/session', person)).body, 'still signed in').not.toBeNull();

    const signedOut = await apiRequest(api, 'POST', '/api/logout');
    expect(signedOut.status).toBe(204);
    expect(signedOut.rawCookie).toContain('Max-Age=0');
  }));
