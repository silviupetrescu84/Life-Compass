import { expect, test, vi } from 'vitest';
import { createApi } from '../../server/api';
import {
  CHECK_INS_STORAGE_KEY,
  CONFLICTS_STORAGE_KEY,
  CORE_STORAGE_KEY,
  DONE_ACTIONS_STORAGE_KEY,
  NOTES_STORAGE_KEY,
  SELECTION_STORAGE_KEY,
} from '../../src/shared/compass-data';
import type { AccountSession } from '../../src/shared/compass-data';
import { REQUEST_FAILED_MESSAGE } from '../../src/shared/errors';
import { note } from '../support/fixtures';
import { apiRequest, ORIGIN, signIn, TEST_NAME, withApi, type SignedIn } from '../support/server';

const person = { email: 'person@example.test', password: 'Compass!', name: TEST_NAME };

/** Saves `body` as the signed-in person and returns the response. */
const put = (api: Parameters<typeof apiRequest>[0], session: SignedIn, body: unknown) =>
  apiRequest(api, 'PUT', '/api/compass', { ...session, body });

test('every response is private and unsniffable; unknown routes are not found', () =>
  withApi(async (api) => {
    for (const [method, url] of [
      ['GET', '/api/missing'],
      ['GET', '/api/compass'],
      ['DELETE', '/api/session'],
    ] as const) {
      const response = await apiRequest(api, method, url);
      expect(response, `${method} ${url}`).toMatchObject({ status: 404, body: { error: 'Page not found.' } });
      expect(response.headers).toMatchObject({ 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
    }
    const withQuery = await apiRequest(api, 'GET', '/api/session?from=test');
    expect(withQuery, 'query strings do not change the route').toMatchObject({ status: 200, body: null });
  }));

test('writes must come from the app origin, or the request host when no origin is configured', async () => {
  await withApi(async (api) => {
    for (const origin of [null, 'https://elsewhere.example.test', 'http://compass.example.test']) {
      const response = await apiRequest(api, 'POST', '/api/signup', { body: person, origin });
      expect(response, String(origin)).toMatchObject({
        status: 403,
        body: { error: 'This request must come from Life Compass.' },
      });
    }
    expect((await apiRequest(api, 'GET', '/api/session', { origin: null })).status, 'reads need no origin').toBe(200);
  });

  await withApi(
    async (api) => {
      const sameHost = { body: person, origin: 'http://compass.example.test' };
      expect((await apiRequest(api, 'POST', '/api/signup', { ...sameHost, origin: ORIGIN })).status).toBe(403);
      const response = await apiRequest(api, 'POST', '/api/signup', sameHost);
      expect(response.status).toBe(201);
      expect(response.rawCookie, 'plain HTTP cookies cannot be Secure').not.toContain('Secure');
    },
    { appOrigin: undefined },
  );
});

test('request bodies must be JSON objects of a reasonable size', () =>
  withApi(async (api) => {
    const signup = (options: Parameters<typeof apiRequest>[3]) => apiRequest(api, 'POST', '/api/signup', options);
    expect(await signup({ body: person, contentType: 'text/plain' })).toMatchObject({
      status: 415,
      body: { error: 'Expected JSON.' },
    });
    expect(await signup({ rawBody: '{not json' })).toMatchObject({ status: 400, body: { error: 'Invalid JSON.' } });
    for (const body of [null, [], 'text', 42]) {
      expect(await signup({ body }), JSON.stringify(body)).toMatchObject({
        status: 400,
        body: { error: 'Invalid request.' },
      });
    }
    const tooLarge = Buffer.alloc(12 * 1024 * 1024 + 1, ' ');
    expect(await signup({ rawBody: tooLarge })).toMatchObject({
      status: 413,
      body: { error: 'The saved data is too large.' },
    });
    const charset = await signup({ body: person, contentType: 'application/json; charset=utf-8' });
    expect(charset.status, 'a charset is allowed').toBe(201);
  }));

test('saved selections must be lists of value IDs; unknown and repeated IDs are dropped', () =>
  withApi(async (api) => {
    const session = await signIn(api, 'signup', person);
    const invalid = [
      [{ [SELECTION_STORAGE_KEY]: ['love'] }, 'Invalid compass data.'],
      [{ [CORE_STORAGE_KEY]: '[not json' }, 'Invalid compass data.'],
      [{ [SELECTION_STORAGE_KEY]: '{"love":true}' }, 'Invalid values selection.'],
      [{ [CORE_STORAGE_KEY]: '["love",1]' }, 'Invalid values selection.'],
    ] as const;
    for (const [body, error] of invalid) {
      expect(await put(api, session, body), JSON.stringify(body)).toMatchObject({ status: 400, body: { error } });
    }

    const messy = JSON.stringify(['love', 'outdated-id', 'love', 'trust']);
    expect((await put(api, session, { [SELECTION_STORAGE_KEY]: messy, other: 'ignored' })).status).toBe(204);
    const { data } = (await apiRequest(api, 'GET', '/api/session', session)).body as AccountSession;
    expect(data).toEqual({ [SELECTION_STORAGE_KEY]: '["love","trust"]' });
  }));

test("saved notes must be objects; entries are normalized, unknown values, old ratings, and answers to other values' questions dropped", () =>
  withApi(async (api) => {
    const session = await signIn(api, 'signup', person);
    for (const notes of ['text', [], { entries: 'text' }, { entries: [] }, {}]) {
      expect(await put(api, session, { [NOTES_STORAGE_KEY]: notes }), JSON.stringify(notes)).toMatchObject({
        status: 400,
        body: { error: 'Invalid request.' },
      });
    }

    const entries = {
      love: {
        definition: 'Care',
        rating: 5,
        actions: 'none',
        extra: true,
        answers: { 'love-reflection-01': 'Daily', 'trust-reflection-01': 'Not for Love' },
      },
      'outdated-id': { definition: 'Gone' },
      trust: 'not a note',
    };
    expect((await put(api, session, { [NOTES_STORAGE_KEY]: { entries } })).status).toBe(204);
    const { data } = (await apiRequest(api, 'GET', '/api/session', session)).body as AccountSession;
    expect(JSON.parse(data[NOTES_STORAGE_KEY] ?? '')).toEqual({
      love: note({ definition: 'Care', answers: { 'love-reflection-01': 'Daily' } }),
      trust: note({}),
    });
  }));

test('check-ins are saved per day and area; invalid days, areas, values, and ratings are dropped', () =>
  withApi(async (api) => {
    const session = await signIn(api, 'signup', person);
    const checkIns = async () => {
      const { data } = (await apiRequest(api, 'GET', '/api/session', session)).body as AccountSession;
      return JSON.parse(data[CHECK_INS_STORAGE_KEY] ?? '{}') as unknown;
    };
    const save = (entries: Record<string, unknown>, clear?: boolean) =>
      put(api, session, { [CHECK_INS_STORAGE_KEY]: { clear, entries } }).then(({ status }) => status);
    for (const invalid of ['text', { entries: [] }]) {
      expect(await put(api, session, { [CHECK_INS_STORAGE_KEY]: invalid })).toMatchObject({ status: 400 });
    }

    const messy = {
      '2026-11-20': {
        general: { love: 5, trust: 0, honesty: 2.5, kindness: '4', 'outdated-id': 3, courage: 1 },
        hobbies: { love: 3 },
        health: 'text',
      },
      '2026-02-30': { general: { love: 4 } },
      yesterday: { general: { love: 4 } },
      '2026-11-19': 'not a check-in',
      // Sent by a page loaded before areas existed: the ratings count as General.
      '2026-11-18': { love: 2 },
    };
    expect(await save(messy)).toBe(204);
    expect(await checkIns()).toEqual({
      '2026-11-20': { general: { love: 5, courage: 1 } },
      '2026-11-19': {},
      '2026-11-18': { general: { love: 2 } },
    });

    // Days saved separately, such as from two devices, are all kept; a day merges area by area and
    // rating by rating.
    expect(await save({ '2026-11-21': { work: { love: 4 } } })).toBe(204);
    expect(
      await save({
        '2026-11-20': { general: { trust: 3 }, health: { love: 1 } },
        '2026-11-19': null,
        '2026-11-18': null,
      }),
    ).toBe(204);
    expect(await checkIns()).toEqual({
      '2026-11-20': { general: { love: 5, courage: 1, trust: 3 }, health: { love: 1 } },
      '2026-11-21': { work: { love: 4 } },
    });

    expect(await save({ '2026-11-22': { general: { love: 2 } } }, true), 'clearing first removes every day').toBe(204);
    expect(await checkIns()).toEqual({ '2026-11-22': { general: { love: 2 } } });
  }));

test('actions done are saved per day and value; invalid days, values, and actions are dropped', () =>
  withApi(async (api) => {
    const session = await signIn(api, 'signup', person);
    const saveDone = (entries: Record<string, unknown>) =>
      put(api, session, { [DONE_ACTIONS_STORAGE_KEY]: { entries } }).then(({ status }) => status);
    expect(
      await saveDone({
        '2026-11-20': { love: ['  Called my sister ', 'Called my sister', 4, ''], 'outdated-id': ['Gone'] },
        '2026-02-30': { love: ['Never'] },
      }),
    ).toBe(204);
    expect(await saveDone({ '2026-11-21': { trust: ['Kept a promise'] } })).toBe(204);
    const { data } = (await apiRequest(api, 'GET', '/api/session', session)).body as AccountSession;
    expect(JSON.parse(data[DONE_ACTIONS_STORAGE_KEY] ?? '{}')).toEqual({
      '2026-11-20': { love: ['Called my sister'] },
      '2026-11-21': { trust: ['Kept a promise'] },
    });
  }));

test('values conflicts are saved per pair of values; invalid pairs and answers are dropped', () =>
  withApi(async (api) => {
    const session = await signIn(api, 'signup', person);
    expect(
      (
        await put(api, session, {
          [CONFLICTS_STORAGE_KEY]: {
            entries: {
              'love+trust': { difficult: 'Evenings', honor: 4 },
              'trust+love': { difficult: 'Backwards' },
              'love+love': { difficult: 'Twice' },
            },
          },
        })
      ).status,
    ).toBe(204);
    const { data } = (await apiRequest(api, 'GET', '/api/session', session)).body as AccountSession;
    expect(JSON.parse(data[CONFLICTS_STORAGE_KEY] ?? '{}')).toEqual({
      'love+trust': { difficult: 'Evenings', honor: '' },
    });
  }));

test('unexpected failures are logged and answered with a general message', async () => {
  const api = createApi({ databaseFile: ':memory:', appOrigin: ORIGIN });
  api.close();
  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const response = await apiRequest(api, 'GET', '/api/session', { cookie: `life_compass_session=${'a'.repeat(64)}` });
  expect(response).toMatchObject({ status: 500, body: { error: REQUEST_FAILED_MESSAGE } });
  expect(log).toHaveBeenCalledOnce();
});
