import { expect, test } from 'vitest';
import {
  createDoneActions,
  MAX_DONE_ACTION_LENGTH,
  MAX_DONE_ACTIONS,
  toDayActions,
} from '../../src/features/values/done-actions';
import { DONE_ACTIONS_STORAGE_KEY } from '../../src/shared/compass-data';
import { blockedStorage, memoryStorage, readJson } from '../support/storage';

const TODAY = '2026-11-21';
const now = () => new Date(2026, 10, 21, 20);
const saved = (storage: ReturnType<typeof memoryStorage>) =>
  readJson<Record<string, unknown>>(storage, DONE_ACTIONS_STORAGE_KEY);

test("a day's actions keep known values' texts, trimmed, without blanks or repeats, up to 5 each", () => {
  expect(MAX_DONE_ACTIONS).toBe(5);
  expect(
    toDayActions({
      love: ['  Called my sister ', '', 'Called my sister', 4, 'x'.repeat(MAX_DONE_ACTION_LENGTH + 3)],
      trust: 'not a list',
      'outdated-id': ['Gone'],
      kindness: ['1', '2', '3', '4', '5', '6'],
      joy: [],
    }),
  ).toStrictEqual({
    love: ['Called my sister', 'x'.repeat(MAX_DONE_ACTION_LENGTH)],
    kindness: ['1', '2', '3', '4', '5'],
  });
  for (const invalid of [null, 'text', 4]) expect(toDayActions(invalid), String(invalid)).toStrictEqual({});
});

test("today's actions are saved as soon as they are added or removed, per value", () => {
  const storage = memoryStorage();
  const done = createDoneActions(storage, now);
  expect(done.today()).toBe(TODAY);
  expect(done.forDay(TODAY, 'love')).toStrictEqual([]);

  expect(done.add('love', '  Called my sister  ')).toBe(true);
  expect(done.add('trust', 'Kept a promise')).toBe(true);
  expect(saved(storage), 'saved at once').toStrictEqual({
    [TODAY]: { love: ['Called my sister'], trust: ['Kept a promise'] },
  });
  expect(done.add('love', 'Called my sister'), 'the same action once a day').toBe(false);
  expect(done.add('love', '   '), 'nothing to add').toBe(false);
  for (let index = 2; index <= MAX_DONE_ACTIONS; index++) expect(done.add('love', `Action ${index}`)).toBe(true);
  expect(done.add('love', 'One too many'), 'at most 5 a day').toBe(false);
  expect(done.forDay(TODAY, 'love')).toHaveLength(MAX_DONE_ACTIONS);

  done.remove('love', 'Action 3');
  expect(done.forDay(TODAY, 'love')).toStrictEqual(['Called my sister', 'Action 2', 'Action 4', 'Action 5']);
  for (const action of done.forDay(TODAY, 'love')) done.remove('love', action);
  expect(saved(storage), 'a value with none left is dropped').toStrictEqual({ [TODAY]: { trust: ['Kept a promise'] } });
  expect(createDoneActions(storage, now).forDay(TODAY, 'trust'), 'restored after a reload').toStrictEqual([
    'Kept a promise',
  ]);
});

test('earlier days are kept as they were: only today can change', () => {
  const storage = memoryStorage({
    [DONE_ACTIONS_STORAGE_KEY]: JSON.stringify({ '2026-11-20': { love: ['Cooked dinner'] }, '2026-02-30': {} }),
  });
  const done = createDoneActions(storage, now);
  done.remove('love', 'Cooked dinner');
  expect(done.forDay('2026-11-20', 'love'), 'removing only touches today').toStrictEqual(['Cooked dinner']);
  done.add('love', 'Called my sister');
  expect(saved(storage)).toStrictEqual({
    '2026-11-20': { love: ['Cooked dinner'] },
    [TODAY]: { love: ['Called my sister'] },
  });
  const tomorrow = createDoneActions(storage, () => new Date(2026, 10, 22, 8));
  expect(tomorrow.forDay(tomorrow.today(), 'love'), 'a new day starts empty').toStrictEqual([]);
  tomorrow.remove('love', 'Called my sister');
  expect(tomorrow.forDay(TODAY, 'love'), 'yesterday is a record now').toStrictEqual(['Called my sister']);
});

test('clear removes every day, and actions work for the visit when storage is unavailable', () => {
  const storage = memoryStorage({ 'unrelated-key': 'keep' });
  const done = createDoneActions(storage, now);
  done.add('love', 'Called my sister');
  done.clear();
  expect(storage.getItem(DONE_ACTIONS_STORAGE_KEY)).toBe(null);
  expect(storage.getItem('unrelated-key')).toBe('keep');
  expect(done.forDay(TODAY, 'love')).toStrictEqual([]);

  // `undefined` falls back to browserStorage(), which finds no `window` in Node; the clock is the real one.
  for (const unavailable of [blockedStorage(), undefined]) {
    const visit = createDoneActions(unavailable);
    expect(visit.add('love', 'Called my sister')).toBe(true);
    expect(visit.forDay(visit.today(), 'love')).toStrictEqual(['Called my sister']);
    expect(visit.isPersistenceAvailable()).toBe(false);
  }
});
