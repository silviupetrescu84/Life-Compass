import { expect, test } from 'vitest';
import { addDays } from '../../src/shared/days';
import { DAILY_ACTION_COUNT, dailyActions } from '../../src/features/values/daily-actions';
import { values } from '../../src/features/values/values.data';
import { pick, seededRandom } from '../../src/shared/random';
import { value } from '../support/compass';

const TODAY = '2026-11-21';

test('seeded numbers are the same for the same seed, differ between seeds, and spread from 0 to 1', () => {
  const sequence = (seed: string) => Array.from({ length: 5 }, seededRandom(seed));
  expect(sequence('love')).toStrictEqual(sequence('love'));
  expect(sequence('love')).not.toStrictEqual(sequence('trust'));
  const many = Array.from({ length: 10_000 }, seededRandom('spread'));
  expect(many.every((number) => number >= 0 && number < 1)).toBe(true);
  const quarters = [0, 1, 2, 3].map((quarter) => many.filter((number) => Math.floor(number * 4) === quarter).length);
  for (const count of quarters) expect(count, 'roughly a quarter in each quarter').toBeGreaterThan(2_300);
});

test('picking takes different items, in the order picked, and never more than there are', () => {
  const items = ['a', 'b', 'c', 'd'];
  const picked = pick(items, 3, seededRandom('pick'));
  expect(new Set(picked).size).toBe(3);
  expect(picked.every((item) => items.includes(item))).toBe(true);
  expect(pick(items, 3, seededRandom('pick')), 'the same seed picks the same').toStrictEqual(picked);
  expect(pick(items, 9, seededRandom('pick')).sort()).toStrictEqual(items);
  expect(items, 'the list itself is left alone').toStrictEqual(['a', 'b', 'c', 'd']);
});

test("every value's library entry has actions to suggest", () => {
  for (const { id, actions } of values) expect(actions.length, id).toBeGreaterThanOrEqual(DAILY_ACTION_COUNT);
});

test("three of a value's actions are suggested each day: the same all day, another choice the next", () => {
  const love = value('love');
  const today = dailyActions(love, TODAY);
  expect(today).toHaveLength(3);
  expect(new Set(today).size).toBe(3);
  expect(today.every((action) => love.actions.includes(action))).toBe(true);
  expect(dailyActions(love, TODAY), 'worked out again, the same').toStrictEqual(today);
  expect(dailyActions(value('trust'), TODAY).every((action) => value('trust').actions.includes(action))).toBe(true);

  const year = Array.from({ length: 365 }, (_, index) => dailyActions(love, addDays(TODAY, index)));
  const changed = year.filter((actions, index) => index > 0 && actions.join() !== year[index - 1]!.join()).length;
  expect(changed, 'almost every day brings a new choice').toBeGreaterThan(330);
  expect(new Set(year.flat()).size, 'over a year, every action comes up').toBe(love.actions.length);
});
