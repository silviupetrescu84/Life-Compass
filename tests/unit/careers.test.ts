import { expect, test } from 'vitest';
import library from '../../life_compass_careers.json' with { type: 'json' };
import { careers, careersFor, careersNote, MIN_SHARED_VALUES } from '../../src/features/careers/careers';
import { values } from '../../src/features/values/values.data';
import { value } from '../support/compass';

test('every career links to known values, enough to share several, and every value links to a career', () => {
  expect(
    careers.map((career) => career.values),
    'no link is dropped as unknown',
  ).toStrictEqual(library.careers.map((career) => career.values));
  expect(new Set(careers.map((career) => career.id)).size, 'IDs are unique').toBe(careers.length);
  for (const career of careers) {
    expect(career.values.length, career.id).toBeGreaterThanOrEqual(12);
    expect(new Set(career.values).size, `${career.id} lists each value once`).toBe(career.values.length);
  }
  const linked = new Set(careers.flatMap((career) => career.values));
  expect(values.filter((item) => !linked.has(item.id)).map((item) => item.id)).toStrictEqual([]);
  expect(careersNote).toMatch(/not advice/);
});

test('careers sharing enough values show, those sharing the most first, naming them in the order given', () => {
  const chosen = ['trust', 'honesty', 'responsibility', 'reliability'].map(value);
  const matches = careersFor(chosen);
  expect(
    matches.slice(0, 2).map(({ career, shared }) => [career.id, shared]),
    'all four shared; ties keep the order of the library',
  ).toStrictEqual([
    ['accountant', chosen],
    ['financial-planner', chosen],
  ]);
  const counts = matches.map(({ shared }) => shared.length);
  expect(counts, 'most shared first').toStrictEqual([...counts].sort((a, b) => b - a));
  expect(Math.min(...counts)).toBe(MIN_SHARED_VALUES);
  const fewest = matches
    .filter(({ shared }) => shared.length === MIN_SHARED_VALUES)
    .map(({ career }) => careers.indexOf(career));
  expect(fewest, 'ties keep the order of the library').toStrictEqual([...fewest].sort((a, b) => a - b));
  const playful = ['humor', 'lightheartedness', 'fun', 'playfulness'].slice(0, MIN_SHARED_VALUES).map(value);
  expect(careersFor(playful.slice(1)), 'one value fewer is not enough').toStrictEqual([]);
  expect(careersFor(playful).map(({ career }) => career.id)).toStrictEqual(['comedy-writer']);
});
