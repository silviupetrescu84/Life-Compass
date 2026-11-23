import { expect, test } from 'vitest';
import {
  createConflicts,
  EMPTY_CONFLICT,
  isPairKey,
  pairKey,
  toConflict,
} from '../../src/features/conflicts/conflicts';
import { MAX_NOTE_LENGTH } from '../../src/features/values/values.notes';
import { CONFLICTS_STORAGE_KEY } from '../../src/shared/compass-data';
import { blockedStorage, memoryStorage, readJson } from '../support/storage';

const saved = (storage: ReturnType<typeof memoryStorage>) =>
  readJson<Record<string, unknown>>(storage, CONFLICTS_STORAGE_KEY);

test('a pair of values has one key, whichever way round it is chosen', () => {
  expect(pairKey('trust', 'love')).toBe('love+trust');
  expect(pairKey('love', 'trust')).toBe('love+trust');
  expect(isPairKey('love+trust')).toBe(true);
  for (const key of ['trust+love', 'love+love', 'love', 'love+outdated-id', 'love+trust+joy', '', '+']) {
    expect(isPairKey(key), key).toBe(false);
  }
});

test('answers are kept as text, capped in length; anything else is empty', () => {
  expect(toConflict({ difficult: 'Evenings', honor: 7, extra: 'dropped' })).toStrictEqual({
    difficult: 'Evenings',
    honor: '',
  });
  expect(toConflict({ difficult: 'x'.repeat(MAX_NOTE_LENGTH + 1) }).difficult).toHaveLength(MAX_NOTE_LENGTH);
  for (const invalid of [null, 'text', 4]) expect(toConflict(invalid), String(invalid)).toStrictEqual(EMPTY_CONFLICT);
});

test('answers are kept per pair, unsaved until saved, and a pair with nothing written is not stored', () => {
  const storage = memoryStorage();
  const conflicts = createConflicts(storage);
  const pair = pairKey('love', 'trust');
  expect(conflicts.get(pair)).toStrictEqual(EMPTY_CONFLICT);
  conflicts.edit(pair, { difficult: 'Late evenings', honor: '' });
  expect(conflicts.get(pair).difficult, 'edits show before saving').toBe('Late evenings');
  expect(conflicts.unsavedPairs()).toStrictEqual(new Set([pair]));
  expect(storage.getItem(CONFLICTS_STORAGE_KEY)).toBe(null);
  conflicts.edit('love+love', { difficult: 'Ignored', honor: '' });
  expect(conflicts.unsavedPairs().size, 'not a pair').toBe(1);

  conflicts.save();
  expect(saved(storage)).toStrictEqual({ [pair]: { difficult: 'Late evenings', honor: '' } });
  expect(createConflicts(storage).get(pair).difficult, 'restored after a reload').toBe('Late evenings');
  conflicts.edit(pair, EMPTY_CONFLICT);
  conflicts.save();
  expect(storage.getItem(CONFLICTS_STORAGE_KEY), 'emptied, nothing is stored').toBe(null);
});

test('saved pairs are normalized; clear removes them all; without storage they last for the visit', () => {
  const storage = memoryStorage({
    [CONFLICTS_STORAGE_KEY]: JSON.stringify({
      'love+trust': { difficult: 'Evenings', honor: 'Plan together' },
      'trust+love': { difficult: 'Backwards' },
      'love+outdated-id': { difficult: 'Gone' },
      'joy+love': { difficult: '', honor: '' },
    }),
    'unrelated-key': 'keep',
  });
  const conflicts = createConflicts(storage);
  expect(saved(storage)).toStrictEqual({ 'love+trust': { difficult: 'Evenings', honor: 'Plan together' } });
  conflicts.clear();
  expect([storage.getItem(CONFLICTS_STORAGE_KEY), storage.getItem('unrelated-key')]).toStrictEqual([null, 'keep']);
  expect(conflicts.get('love+trust')).toStrictEqual(EMPTY_CONFLICT);

  // `undefined` falls back to browserStorage(), which finds no `window` in Node.
  for (const unavailable of [blockedStorage(), undefined]) {
    const visit = createConflicts(unavailable);
    visit.edit('love+trust', { difficult: 'Evenings', honor: '' });
    visit.save();
    expect(visit.get('love+trust').difficult).toBe('Evenings');
    expect(visit.isPersistenceAvailable()).toBe(false);
  }
});
