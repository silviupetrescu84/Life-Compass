import { expect, test, vi } from 'vitest';
import { COMPASS_STORAGE_KEYS, isCompassStorageKey } from '../../src/shared/compass-data';
import {
  isValidLoginPassword,
  isValidSignupPassword,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PASSWORD_REQUIREMENTS,
} from '../../src/shared/credentials';
import { errorMessage, REQUEST_FAILED_MESSAGE } from '../../src/shared/errors';
import { browserStorage, createJsonStorage, persistenceNote } from '../../src/shared/storage';
import { countValues } from '../../src/shared/text';
import { blockedStorage, memoryStorage } from '../support/storage';
import { INVALID_SIGNUP_PASSWORDS } from '../support/fixtures';

test('browserStorage uses localStorage and falls back when it is inaccessible', () => {
  const localStorage = memoryStorage();
  vi.stubGlobal('window', { localStorage });
  expect(browserStorage()).toBe(localStorage);
  vi.stubGlobal('window', {
    get localStorage() {
      throw new DOMException('Access denied', 'SecurityError');
    },
  });
  expect(browserStorage()).toBe(undefined);
  vi.stubGlobal('window', undefined);
  expect(browserStorage()).toBe(undefined);
});

test('JSON storage round-trips values and treats missing or malformed entries as absent', () => {
  const storage = memoryStorage({ broken: '{not json' });
  const store = createJsonStorage(storage);
  expect(store.read('missing')).toBe(undefined);
  expect(store.read('broken')).toBe(undefined);
  store.write('notes', { love: { definition: 'Showing up' } });
  expect(storage.getItem('notes')).toBe('{"love":{"definition":"Showing up"}}');
  expect(store.read('notes')).toStrictEqual({ love: { definition: 'Showing up' } });
  store.remove('notes');
  expect(store.read('notes')).toBe(undefined);
  expect(store.isAvailable(), 'malformed data is not a storage failure').toBe(true);
});

test('JSON storage reports unavailable, blocked, or full storage without throwing', () => {
  const missing = createJsonStorage(undefined);
  expect(missing.isAvailable()).toBe(false);
  missing.write('key', 1);
  missing.remove('key');
  expect(missing.read('key')).toBe(undefined);

  const blocked = createJsonStorage(blockedStorage());
  expect(blocked.isAvailable()).toBe(true);
  expect(blocked.read('key')).toBe(undefined);
  expect(blocked.isAvailable()).toBe(false);

  const full = memoryStorage();
  full.full = true;
  const quota = createJsonStorage(full);
  quota.remove('key');
  expect(quota.isAvailable()).toBe(true);
  quota.write('key', 'too much');
  expect(quota.isAvailable()).toBe(false);
});

test('persistence notes and value counts use consistent wording', () => {
  expect(persistenceNote(true, 'notes')).toBe('Saved on this device. You can change these later.');
  expect(persistenceNote(false, 'notes')).toBe('Storage unavailable. Your notes will last for this visit only.');
  expect(countValues(0)).toBe('0 values');
  expect(countValues(1)).toBe('1 value');
  expect(countValues(120)).toBe('120 values');
});

test('compass storage keys are recognised, and nothing else is', () => {
  for (const key of COMPASS_STORAGE_KEYS) expect(isCompassStorageKey(key), key).toBe(true);
  for (const key of ['', 'unrelated', 'life-compass.other']) expect(isCompassStorageKey(key), key).toBe(false);
});

test('signup passwords need the length, an uppercase letter, and a special character', () => {
  expect(PASSWORD_REQUIREMENTS).toContain(`${PASSWORD_MIN_LENGTH}–${PASSWORD_MAX_LENGTH} characters`);
  const shortest = 'Abcdef!x';
  expect(shortest).toHaveLength(PASSWORD_MIN_LENGTH);
  expect(isValidSignupPassword(shortest)).toBe(true);
  expect(isValidSignupPassword('Ä!' + 'b'.repeat(PASSWORD_MAX_LENGTH - 2)), 'longest, non-ASCII uppercase').toBe(true);
  expect(isValidSignupPassword('A!🌱🌱🌱🌱🌱🌱'), 'emoji count as one character each').toBe(true);
  expect(isValidSignupPassword('A!🌱🌱🌱🌱🌱'), 'seven characters, though 12 UTF-16 units').toBe(false);
  for (const password of INVALID_SIGNUP_PASSWORDS) expect(isValidSignupPassword(password), password).toBe(false);
});

test('sign-in passwords only need the length, so older passwords keep working', () => {
  expect(isValidLoginPassword('x'.repeat(PASSWORD_MIN_LENGTH))).toBe(true);
  expect(isValidLoginPassword('x'.repeat(PASSWORD_MAX_LENGTH))).toBe(true);
  expect(isValidLoginPassword('x'.repeat(PASSWORD_MIN_LENGTH - 1))).toBe(false);
  expect(isValidLoginPassword('x'.repeat(PASSWORD_MAX_LENGTH + 1))).toBe(false);
});

test('caught errors show their message, and anything else a general one', () => {
  expect(errorMessage(new Error('Could not log out.'))).toBe('Could not log out.');
  expect(errorMessage(new TypeError('Failed to fetch'))).toBe('Failed to fetch');
  for (const thrown of [new Error(''), 'text', undefined, { message: 'not an Error' }]) {
    expect(errorMessage(thrown)).toBe(REQUEST_FAILED_MESSAGE);
  }
});
