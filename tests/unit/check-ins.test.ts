import { expect, test } from 'vitest';
import {
  areaAverages,
  AREA_LABELS,
  AREAS,
  createCheckIns,
  isArea,
  NEW_DAY_RATING,
  toAreaRatings,
  toDayCheckIn,
  type DayCheckIn,
} from '../../src/features/check-ins/check-ins';
import { formatDay, fromDayKey, isDayKey, toDayKey } from '../../src/shared/days';
import { CHECK_INS_STORAGE_KEY } from '../../src/shared/compass-data';
import { isRating, MAX_RATING, MIN_RATING, RATINGS } from '../../src/shared/ratings';
import { TODAY } from '../support/clock';
import { blockedStorage, memoryStorage, readJson } from '../support/storage';

const LOVE_AND_TRUST = ['love', 'trust'];
const now = () => new Date(2026, 10, 21, 23, 59);
const saved = (storage: ReturnType<typeof memoryStorage>) =>
  readJson<Record<string, unknown>>(storage, CHECK_INS_STORAGE_KEY);

test('ratings are whole numbers from 1 to 5', () => {
  expect([RATINGS, MIN_RATING, MAX_RATING]).toStrictEqual([[1, 2, 3, 4, 5], 1, 5]);
  for (const rating of RATINGS) expect(isRating(rating)).toBe(true);
  for (const invalid of [0, 6, 2.5, '3', null, undefined]) expect(isRating(invalid), String(invalid)).toBe(false);
});

test('days are local calendar dates written as YYYY-MM-DD', () => {
  expect(toDayKey(new Date(2026, 0, 5, 0, 0))).toBe('2026-01-05');
  expect(toDayKey(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31');
  expect(fromDayKey('2026-03-09')).toStrictEqual(new Date(2026, 2, 9));
  expect(formatDay(TODAY)).toBe('Saturday 21 November');
  for (const day of ['2026-11-21', '2028-02-29', '1999-01-01']) expect(isDayKey(day), day).toBe(true);
  for (const day of ['2026-02-29', '2026-13-01', '2026-11-31', '2026-1-05', '26-11-21', 'yesterday', '2026-11-21T00'])
    expect(isDayKey(day), day).toBe(false);
});

test('there are five areas of life, General first', () => {
  expect(AREAS.map((area) => AREA_LABELS[area])).toStrictEqual([
    'General',
    'Relationships',
    'Health',
    'Work',
    'Leisure',
  ]);
  expect(isArea('health')).toBe(true);
  for (const key of ['love', 'Health', '']) expect(isArea(key), key).toBe(false);
});

test('a check-in keeps only ratings of known areas and values', () => {
  expect(toAreaRatings({ love: 5, trust: 0, honesty: 2.5, kindness: '4', 'outdated-id': 3, courage: 1 })).toStrictEqual(
    {
      love: 5,
      courage: 1,
    },
  );
  for (const invalid of [null, 'text', 4, [5, 4]]) expect(toAreaRatings(invalid), String(invalid)).toStrictEqual({});
  expect(
    toDayCheckIn({ general: { love: 5 }, health: { love: 9 }, work: 'text', hobbies: { love: 3 }, love: 2 }),
    'areas without valid ratings, unknown areas, and ratings outside an area are dropped',
  ).toStrictEqual({ general: { love: 5 } });
  expect(toDayCheckIn({ love: 4, trust: 2 }), 'a day saved before areas counts as General').toStrictEqual({
    general: { love: 4, trust: 2 },
  });
  for (const empty of [null, 'text', {}, { love: 9 }])
    expect(toDayCheckIn(empty), JSON.stringify(empty)).toStrictEqual({});
});

test('an area without a check-in shows every value at 5, and edits wait for save', () => {
  const storage = memoryStorage();
  const checkIns = createCheckIns(storage, now);
  expect(checkIns.today()).toBe(TODAY);
  expect(NEW_DAY_RATING).toBe(5);
  expect(checkIns.ratingsFor(TODAY, 'general', ['love', 'trust'])).toStrictEqual({ love: 5, trust: 5 });
  expect(checkIns.checkedInAreas(TODAY, LOVE_AND_TRUST)).toStrictEqual([]);

  checkIns.edit(TODAY, 'health', { love: 3, trust: 5 });
  expect(checkIns.ratingsFor(TODAY, 'health', ['love', 'trust']), 'edits show before saving').toStrictEqual({
    love: 3,
    trust: 5,
  });
  expect(checkIns.ratingsFor(TODAY, 'work', ['love']), 'each area has its own ratings').toStrictEqual({ love: 5 });
  expect(checkIns.unsaved()).toStrictEqual([[TODAY, ['health']]]);
  expect(checkIns.checkedInAreas(TODAY, LOVE_AND_TRUST), 'not until saved').toStrictEqual([]);
  expect(storage.getItem(CHECK_INS_STORAGE_KEY)).toBe(null);

  checkIns.save();
  expect(saved(storage)).toStrictEqual({ [TODAY]: { health: { love: 3, trust: 5 } } });
  expect(checkIns.checkedInAreas(TODAY, LOVE_AND_TRUST)).toStrictEqual(['health']);
  expect(checkIns.unsaved()).toStrictEqual([]);
  checkIns.edit(TODAY, 'health', { love: 3 });
  expect(checkIns.unsaved(), 'the same ratings again are no change').toStrictEqual([]);
  expect(createCheckIns(storage, now).ratingsFor(TODAY, 'health', ['love']), 'restored after a reload').toStrictEqual({
    love: 3,
  });
});

test("editing an area keeps the day's other areas and its ratings of other values, saved or not", () => {
  const storage = memoryStorage({
    [CHECK_INS_STORAGE_KEY]: JSON.stringify({ [TODAY]: { general: { joy: 2, love: 4 }, work: { love: 1 } } }),
  });
  const checkIns = createCheckIns(storage, now);
  checkIns.edit(TODAY, 'general', { love: 1, trust: 3 });
  checkIns.edit(TODAY, 'health', { love: 2 });
  checkIns.edit('2026-11-20', 'leisure', { love: 4 });
  expect(checkIns.unsaved(), 'newest day first, with the areas changed').toStrictEqual([
    [TODAY, ['general', 'health']],
    ['2026-11-20', ['leisure']],
  ]);
  checkIns.edit('2026-11-22', 'general', { love: 5 });
  checkIns.edit('not-a-day', 'general', { love: 5 });
  expect(checkIns.unsaved(), 'future and invalid days are ignored').toHaveLength(2);
  checkIns.save();
  expect(saved(storage)).toStrictEqual({
    [TODAY]: { general: { joy: 2, love: 1, trust: 3 }, work: { love: 1 }, health: { love: 2 } },
    '2026-11-20': { leisure: { love: 4 } },
  });
  expect(checkIns.checkedInAreas(TODAY, ['love']), 'in the order of the areas').toStrictEqual([
    'general',
    'health',
    'work',
  ]);
});

test('today, an area is checked in once every value held now is rated there; earlier days stay as they were', () => {
  const checkIns = createCheckIns(memoryStorage(), now);
  checkIns.edit('2026-11-20', 'general', { love: 4, trust: 2 });
  checkIns.edit(TODAY, 'general', { love: 4, trust: 2 });
  checkIns.edit(TODAY, 'work', { love: 3 });
  checkIns.save();
  expect(checkIns.checkedInAreas(TODAY, LOVE_AND_TRUST)).toStrictEqual(['general']);
  expect(
    checkIns.checkedInAreas(TODAY, ['love', 'kindness']),
    'Kindness, chosen since, is not rated yet',
  ).toStrictEqual([]);
  expect(checkIns.checkedInAreas(TODAY, ['love']), 'a value let go of does not matter').toStrictEqual([
    'general',
    'work',
  ]);
  expect(
    checkIns.checkedInAreas('2026-11-20', ['love', 'kindness']),
    'earlier days keep the values they were checked in with',
  ).toStrictEqual(['general']);
});

test("each value's average in each area counts only the days it was rated there", () => {
  const days: DayCheckIn[] = [
    { general: { love: 4, trust: 2 }, health: { love: 1 } },
    { general: { love: 5 }, work: { joy: 3 } },
  ];
  expect(areaAverages(days, ['love', 'trust', 'courage'])).toStrictEqual({
    general: { love: 4.5, trust: 2 },
    relationships: {},
    health: { love: 1 },
    work: {},
    leisure: {},
  });
  expect(areaAverages([], ['love']).general).toStrictEqual({});
});

test("a value's average and history in an area count only the saved days it was rated there", () => {
  const checkIns = createCheckIns(memoryStorage(), now);
  expect(checkIns.average('love', 'general')).toBe(undefined);
  checkIns.edit('2026-11-19', 'general', { love: 5, trust: 2 });
  checkIns.edit('2026-11-20', 'general', { love: 4 });
  checkIns.edit('2026-11-20', 'health', { love: 1 });
  checkIns.edit(TODAY, 'general', { love: 1, trust: 3 });
  checkIns.save();
  checkIns.edit('2026-11-18', 'general', { love: 1 });
  expect(checkIns.average('love', 'general'), 'unsaved days do not count').toBeCloseTo(10 / 3);
  expect(checkIns.average('trust', 'general'), 'days without a rating do not count as zero').toBe(2.5);
  expect(checkIns.average('love', 'health'), 'each area on its own').toBe(1);
  expect(checkIns.average('joy', 'general')).toBe(undefined);
  expect([...checkIns.history('love', 'general')]).toStrictEqual([
    ['2026-11-19', 5],
    ['2026-11-20', 4],
    [TODAY, 1],
  ]);
  expect([...checkIns.history('love', 'work')]).toStrictEqual([]);
});

test('saved check-ins are normalized: invalid days, areas, values, and ratings are dropped', () => {
  for (const raw of ['{broken', 'null', '[]', '"text"']) {
    const storage = memoryStorage({ [CHECK_INS_STORAGE_KEY]: raw });
    expect(createCheckIns(storage, now).checkedInAreas(TODAY, ['love']), raw).toStrictEqual([]);
    expect(storage.getItem(CHECK_INS_STORAGE_KEY), raw).toBe(null);
  }
  const storage = memoryStorage({
    [CHECK_INS_STORAGE_KEY]: JSON.stringify({
      [TODAY]: { general: { love: 4, trust: 9 }, hobbies: { love: 2 } },
      '2026-02-30': { general: { love: 3 } },
      '2026-11-20': { general: { 'outdated-id': 2 } },
      '2026-11-19': 'not a check-in',
      // Saved before areas existed: the ratings count as General.
      '2026-11-18': { love: 3 },
      // A day after today, such as one saved in a time zone ahead, is kept.
      '2026-11-22': { work: { love: 2 } },
    }),
  });
  const checkIns = createCheckIns(storage, now);
  expect(saved(storage)).toStrictEqual({
    [TODAY]: { general: { love: 4 } },
    '2026-11-18': { general: { love: 3 } },
    '2026-11-22': { work: { love: 2 } },
  });
  expect(checkIns.checkedInAreas('2026-11-20', ['love']), 'a day with no valid ratings is no check-in').toStrictEqual(
    [],
  );
});

test('clear removes every check-in, and check-ins work for the visit when storage is unavailable', () => {
  const storage = memoryStorage({ 'unrelated-key': 'keep' });
  const checkIns = createCheckIns(storage, now);
  checkIns.edit(TODAY, 'general', { love: 2 });
  checkIns.save();
  checkIns.edit('2026-11-20', 'work', { love: 2 });
  checkIns.clear();
  expect(storage.getItem(CHECK_INS_STORAGE_KEY)).toBe(null);
  expect(storage.getItem('unrelated-key')).toBe('keep');
  expect([checkIns.checkedInAreas(TODAY, ['love']), checkIns.unsaved()]).toStrictEqual([[], []]);

  // `undefined` falls back to browserStorage(), which finds no `window` in Node; the clock is the real one.
  for (const unavailable of [blockedStorage(), undefined]) {
    const visit = createCheckIns(unavailable);
    visit.edit(visit.today(), 'general', { love: 3 });
    visit.save();
    expect(visit.checkedInAreas(visit.today(), ['love'])).toStrictEqual(['general']);
    expect(visit.isPersistenceAvailable()).toBe(false);
  }
});
