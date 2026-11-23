import { DatabaseSync } from 'node:sqlite';
import { expect, test } from 'vitest';
import { createApi, type Api } from '../../server/api';
import { openDatabase } from '../../server/database';
import { MAX_PENDING_REQUESTS } from '../../server/friends-db';
import {
  CHECK_INS_STORAGE_KEY,
  CORE_STORAGE_KEY,
  NOTES_STORAGE_KEY,
  SELECTION_STORAGE_KEY,
  type AccountSession,
} from '../../src/shared/compass-data';
import type { FriendsChange } from '../../src/shared/friends';
import { NAME_MAX_LENGTH, NAME_REQUIREMENTS } from '../../src/shared/profile';
import { NO_AVERAGES, note } from '../support/fixtures';
import { apiRequest, ORIGIN, signIn, withApi, withDatabaseFile, type SignedIn } from '../support/server';

const password = 'Compass!';
const ana = { email: 'ana@example.test', password, name: 'Ana' };
const ben = { email: 'ben@example.test', password, name: 'Ben' };
const cai = { email: 'cai@example.test', password, name: 'Cai' };

/** Calls a friends route as `who` and returns the response. */
function friends(api: Api, who: SignedIn, path = '', body?: unknown) {
  return apiRequest(api, path ? 'POST' : 'GET', `/api/friends${path ? `/${path}` : ''}`, { ...who, body });
}
/** Friends as `who` sees them. */
async function overview(api: Api, who: SignedIn) {
  return ((await friends(api, who)).body as FriendsChange).overview;
}

test('signing up needs a name, which the session shows; the profile changes it', () =>
  withApi(async (api) => {
    for (const name of [undefined, '', '   ', 7, 'x'.repeat(NAME_MAX_LENGTH + 1)]) {
      const response = await apiRequest(api, 'POST', '/api/signup', { body: { ...ana, name } });
      expect(response, JSON.stringify(name)).toMatchObject({ status: 400, body: { error: NAME_REQUIREMENTS } });
    }
    const signedUp = await apiRequest(api, 'POST', '/api/signup', { body: { ...ana, name: '  Ana   Lima ' } });
    expect((signedUp.body as AccountSession).name, 'trimmed, with single spaces').toBe('Ana Lima');
    const session = { cookie: signedUp.cookie, accountId: (signedUp.body as AccountSession).accountId };

    const rename = (name: unknown, as: Partial<SignedIn> = session) =>
      apiRequest(api, 'PUT', '/api/profile', { ...as, body: { name } });
    expect(await rename('')).toMatchObject({ status: 400, body: { error: NAME_REQUIREMENTS } });
    expect((await rename('Ana', { cookie: session.cookie })).status, 'only for the signed-in account').toBe(401);
    expect((await rename('Ana')).status).toBe(204);
    expect(((await apiRequest(api, 'GET', '/api/session', session)).body as AccountSession).name).toBe('Ana');
  }));

test('accounts made before names were asked for get an empty name', () =>
  withDatabaseFile((filename) => {
    const old = new DatabaseSync(filename);
    old.exec(`
      CREATE TABLE accounts (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL UNIQUE, salt BLOB NOT NULL,
        password_hash BLOB NOT NULL, compass_data TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(compass_data))) STRICT;
      INSERT INTO accounts (email, salt, password_hash) VALUES ('old@example.test', x'00', x'00');
    `);
    old.close();
    for (const visit of [1, 2]) {
      const db = openDatabase(filename);
      expect(db.getAccount(1), `opened ${visit} times`).toEqual({
        accountId: 1,
        email: 'old@example.test',
        name: '',
        friendRequests: 0,
        data: {},
      });
      db.close();
    }
    return Promise.resolve();
  }));

test('a request is answered by accepting it, and then both see each other with their chosen values', () =>
  withApi(async (api) => {
    const a = await signIn(api, 'signup', ana);
    const b = await signIn(api, 'signup', ben);
    const values = JSON.stringify(['trust', 'love', 'courage']);
    await apiRequest(api, 'PUT', '/api/compass', {
      ...b,
      body: {
        [SELECTION_STORAGE_KEY]: values,
        [CORE_STORAGE_KEY]: values,
        [CHECK_INS_STORAGE_KEY]: {
          entries: {
            '2026-11-20': { general: { trust: 4, love: 2 } },
            '2026-11-21': { general: { trust: 5 }, health: { courage: 3, joy: 1 } },
          },
        },
      },
    });

    const sent = await friends(api, a, 'requests', { email: ' BEN@example.test ' });
    expect(sent).toMatchObject({ status: 200, body: { outcome: 'requested' } });
    expect((sent.body as FriendsChange).overview).toEqual({ friends: [], incoming: [], outgoing: [ben.email] });
    expect(await overview(api, b)).toEqual({
      friends: [],
      incoming: [{ accountId: a.accountId, name: 'Ana', email: ana.email }],
      outgoing: [],
    });
    const session = async (who: SignedIn) =>
      ((await apiRequest(api, 'GET', '/api/session', who)).body as AccountSession).friendRequests;
    expect([await session(a), await session(b)], 'the session counts requests waiting').toEqual([0, 1]);

    const accepted = await friends(api, b, 'accept', { accountId: a.accountId });
    expect(accepted.status).toBe(200);
    expect(await session(b)).toBe(0);
    expect((accepted.body as FriendsChange).overview.friends).toEqual([
      { accountId: a.accountId, name: 'Ana', email: ana.email, valueIds: [], averages: NO_AVERAGES, notes: {} },
    ]);
    expect(await overview(api, a), 'values in the order chosen; the request is gone').toEqual({
      friends: [
        {
          accountId: b.accountId,
          name: 'Ben',
          email: ben.email,
          valueIds: ['trust', 'love', 'courage'],
          // Each value's average in each area, over the days it was rated; Joy is not on the compass.
          averages: { ...NO_AVERAGES, general: { trust: 4.5, love: 2 }, health: { courage: 3 } },
          notes: {},
        },
      ],
      incoming: [],
      outgoing: [],
    });
    expect(await friends(api, b, 'accept', { accountId: a.accountId })).toMatchObject({
      status: 404,
      body: { error: 'This request is no longer waiting for an answer.' },
    });
    expect(await friends(api, a, 'requests', { email: ben.email })).toMatchObject({
      status: 409,
      body: { error: 'You are already friends.' },
    });

    const removed = await friends(api, b, 'remove', { accountId: a.accountId });
    expect((removed.body as FriendsChange).overview.friends, 'for both').toEqual([]);
    expect((await overview(api, a)).friends).toEqual([]);
  }));

test('friends see what each other wrote about the values both hold, and nothing else they wrote', () =>
  withApi(async (api) => {
    const a = await signIn(api, 'signup', ana);
    const b = await signIn(api, 'signup', ben);
    const save = (who: SignedIn, valueIds: string[], notes: Record<string, unknown>) =>
      apiRequest(api, 'PUT', '/api/compass', {
        ...who,
        body: {
          [SELECTION_STORAGE_KEY]: JSON.stringify(valueIds),
          [CORE_STORAGE_KEY]: JSON.stringify(valueIds),
          [NOTES_STORAGE_KEY]: { entries: notes },
        },
      });
    await save(a, ['trust', 'joy'], {
      trust: note({ definition: 'Keeping my word' }),
      love: note({ reflection: 'Not on my compass' }),
    });
    await save(b, ['trust', 'love', 'courage'], {
      trust: note({ principles: ['Say what I mean'], answers: { 'trust-reflection-01': 'After a hard year' } }),
      love: note({ definition: 'Showing up' }),
      courage: note({ definition: 'Speaking first' }),
    });
    await friends(api, a, 'requests', { email: ben.email });
    await friends(api, b, 'accept', { accountId: a.accountId });

    expect((await overview(api, a)).friends[0]?.notes, 'Ana holds Trust but not Love or Courage').toEqual({
      trust: note({ principles: ['Say what I mean'], answers: { 'trust-reflection-01': 'After a hard year' } }),
    });
    expect((await overview(api, b)).friends[0]?.notes, 'Ben does not hold Joy').toEqual({
      trust: note({ definition: 'Keeping my word' }),
    });
  }));

test('two people asking each other become friends at once', () =>
  withApi(async (api) => {
    const a = await signIn(api, 'signup', ana);
    const b = await signIn(api, 'signup', ben);
    await friends(api, a, 'requests', { email: ben.email });
    const both = await friends(api, b, 'requests', { email: ana.email });
    expect(both.body).toMatchObject({ outcome: 'friends', overview: { incoming: [], outgoing: [] } });
    expect((await overview(api, a)).friends.map((friend) => friend.name)).toEqual(['Ben']);
  }));

test('a request to an email without an account answers the same, and waits for whoever signs up with it', () =>
  withApi(async (api) => {
    const a = await signIn(api, 'signup', ana);
    const b = await signIn(api, 'signup', ben);
    const toAccount = await friends(api, a, 'requests', { email: ben.email });
    const toNobody = await friends(api, a, 'requests', { email: cai.email });
    expect([toAccount.status, toNobody.status]).toEqual([200, 200]);
    expect((toNobody.body as FriendsChange).outcome, 'nothing reveals whether an account exists').toBe('requested');
    expect((toNobody.body as FriendsChange).overview.outgoing).toEqual([ben.email, cai.email]);

    const c = await signIn(api, 'signup', cai);
    expect((await overview(api, c)).incoming.map((person) => person.name)).toEqual(['Ana']);
    await friends(api, c, 'decline', { accountId: a.accountId });
    expect(await overview(api, c)).toEqual({ friends: [], incoming: [], outgoing: [] });
    expect((await overview(api, a)).outgoing, 'declining removes the request').toEqual([ben.email]);
    await friends(api, a, 'cancel', { email: ben.email });
    expect((await overview(api, b)).incoming, 'cancelling too').toEqual([]);
  }));

test('requests must name a valid email, not your own, and not too many at once', () =>
  withApi(async (api) => {
    const a = await signIn(api, 'signup', ana);
    for (const email of ['not an email', undefined, 42]) {
      expect(await friends(api, a, 'requests', { email }), String(email)).toMatchObject({
        status: 400,
        body: { error: 'Enter a valid email address.' },
      });
    }
    expect(await friends(api, a, 'requests', { email: 'ANA@example.test' })).toMatchObject({
      status: 400,
      body: { error: 'That is your own email. Enter a friend’s email instead.' },
    });
    for (let index = 0; index < MAX_PENDING_REQUESTS; index++) {
      await friends(api, a, 'requests', { email: `friend${index}@example.test` });
    }
    expect(await friends(api, a, 'requests', { email: 'one-more@example.test' })).toMatchObject({
      status: 429,
      body: {
        error: `You have ${MAX_PENDING_REQUESTS} requests waiting for an answer. Cancel some before sending more.`,
      },
    });
    expect((await friends(api, a, 'requests', { email: 'friend0@example.test' })).status, 'asking again is fine').toBe(
      200,
    );
    for (const body of [{}, { accountId: '1' }, { accountId: 1.5 }]) {
      expect((await friends(api, a, 'accept', body)).status, JSON.stringify(body)).toBe(400);
    }
  }));

test('friends are only for the signed-in account, and writes must come from the app', () =>
  withApi(async (api) => {
    const a = await signIn(api, 'signup', ana);
    expect((await friends(api, { cookie: a.cookie, accountId: a.accountId + 1 })).status).toBe(401);
    expect((await friends(api, { cookie: undefined, accountId: a.accountId })).status).toBe(401);
    const foreign = await apiRequest(api, 'POST', '/api/friends/requests', {
      ...a,
      origin: 'https://elsewhere.example.test',
      body: { email: ben.email },
    });
    expect(foreign.status).toBe(403);
  }));

test('friends survive a restart', () =>
  withDatabaseFile(async (filename) => {
    let api = createApi({ databaseFile: filename, appOrigin: ORIGIN });
    const a = await signIn(api, 'signup', ana);
    const b = await signIn(api, 'signup', ben);
    await friends(api, a, 'requests', { email: ben.email });
    await friends(api, b, 'accept', { accountId: a.accountId });
    api.close();
    api = createApi({ databaseFile: filename, appOrigin: ORIGIN });
    try {
      expect((await overview(api, a)).friends.map((friend) => friend.email)).toEqual([ben.email]);
    } finally {
      api.close();
    }
  }));
