import { expect, test } from 'vitest';
import { createValueSearch } from '../../src/features/values/values.search';
import { values } from '../../src/features/values/values.data';
import type { Value } from '../../src/features/values/values.types';
import { editDistance, indexWords, searchWords } from '../../src/shared/fuzzy';
import { value } from '../support/compass';

const search = createValueSearch(values);
/** The names of the values matching a query, best first. */
const names = (query: string, category: string | null = null) =>
  search.search(query, category).matches.map(({ value }) => value.name);

test('words are compared without case, accents, or punctuation; hyphenated words are also indexed joined up', () => {
  expect(searchWords("Café's  OPEN—now!")).toStrictEqual(['cafe', 's', 'open', 'now']);
  expect(searchWords('  ')).toStrictEqual([]);
  expect(indexWords('Self-compassion and open-minded-ness')).toStrictEqual([
    'self',
    'compassion',
    'and',
    'open',
    'minded',
    'ness',
    'selfcompassion',
    'openmindedness',
  ]);
});

test('the edit distance counts added, removed, replaced, and swapped letters, up to a limit', () => {
  expect(editDistance('love', 'love', 1)).toBe(0);
  expect(editDistance('lovr', 'love', 1), 'replaced').toBe(1);
  expect(editDistance('lve', 'love', 1), 'removed').toBe(1);
  expect(editDistance('loove', 'love', 1), 'added').toBe(1);
  expect(editDistance('lvoe', 'love', 1), 'swapped').toBe(1);
  expect(editDistance('honsty', 'honesty', 2)).toBe(1);
  expect(editDistance('kindness', 'kin', 2), 'far apart in length').toBe(3);
  expect(editDistance('abcd', 'wxyz', 1), 'stops once past the limit').toBe(2);
  expect(editDistance('ab', 'ba', 2)).toBe(1);
});

test('an empty query lists every value in library order, in the category chosen', () => {
  expect(search.search('', null)).toStrictEqual({
    matches: values.map((value) => ({ value, reason: null })),
    closeTo: null,
  });
  expect(names('   ', 'Love & Relationships')).toStrictEqual(
    values.filter((value) => value.category === 'Love & Relationships').map((value) => value.name),
  );
});

test('words from actions find their values, best first, saying which action matched', () => {
  const { matches, closeTo } = search.search('thoughtful gesture', null);
  expect(matches.slice(0, 2)).toStrictEqual([
    { value: value('love'), reason: 'Action: Plan a small thoughtful gesture' },
    {
      value: value('affection'),
      reason: 'Action: Show warmth through a small thoughtful gesture',
    },
  ]);
  expect(closeTo).toBe(null);
  expect(names('express warmth')[0], 'the start of a word is enough: "Expressing warmth and fondness"').toBe(
    'Affection',
  );
});

test('the value named is first; matches in its name or description need no reason', () => {
  const [love, ...others] = search.search('love', null).matches;
  expect([love?.value.name, love?.reason]).toStrictEqual(['Love', null]);
  expect(others[0]?.reason).toBe('Action: Choose a color combination you love');
  expect(names('nature walk').slice(0, 2), 'a name outweighs an action').toStrictEqual(['Nature', 'Harmony']);
  expect(names('selfcompassion')).toStrictEqual(['Self-compassion']);
  expect(names('self compassion')).toStrictEqual(['Self-compassion']);
});

test('questions and connections are searched too', () => {
  expect(
    search.search('vulnerable', null).matches.map(({ value, reason }) => [value.name, reason?.split(':')[0]]),
  ).toContainEqual(['Love', 'Connection']);
  const courage = search.search('courag', null).matches;
  expect(courage[0]?.value.name).toBe('Courage');
  expect(courage.map(({ reason }) => reason?.split(':')[0])).toContain('Question');
  expect(names('Integrity & Character', 'Integrity & Character'), 'and categories').toContain('Honesty');
});

test('a word with no match is read as the closest word a letter or two away', () => {
  expect(search.search('lovr', null).closeTo).toBe('love');
  expect(names('lovr')[0]).toBe('Love');
  expect(names('lvoe')[0], 'two letters swapped').toBe('Love');
  expect(search.search('honsty', null)).toMatchObject({ closeTo: 'honesty' });
  expect(search.search('curiousity', null)).toMatchObject({ closeTo: 'curiosity' });
  expect(search.search('expresing warmth', null)).toMatchObject({ closeTo: 'expressing warmth' });
  expect(names('expresing warmth')).toStrictEqual(['Affection']);
});

test('close words are only a fallback, and short or unknown words are not guessed', () => {
  const onlyLive = names('live').filter((name) => !names('love').includes(name));
  expect(onlyLive.length, '"love" does not also find what says "live"').toBeGreaterThan(0);
  expect(search.search('love', null).closeTo).toBe(null);
  expect(search.search('selfcare', null), 'eight letters may be one letter off, not two').toStrictEqual({
    matches: [],
    closeTo: null,
  });
  expect(search.search('zzz', null).matches, 'three letters must match as typed').toStrictEqual([]);
  expect(search.search('zzzzzzzzzz', null)).toStrictEqual({ matches: [], closeTo: null });
  expect(search.search('no such value', null), '"such" is close to "much", but nothing matches').toStrictEqual({
    matches: [],
    closeTo: null,
  });
});

test('common words are left out of a query with other words, and every other word must match', () => {
  expect(names('a thoughtful gesture')).toStrictEqual(names('thoughtful gesture'));
  expect(names('the').length, 'a query of only common words still searches').toBeGreaterThan(0);
  expect(names('thoughtful zebra')).toStrictEqual([]);
  expect(names('love', 'Joy & Appreciation'), 'within the category chosen').not.toContain('Love');
});

test('of the close words, the fewest letters off wins, then the most common', () => {
  const made = (id: string, description: string): Value => ({
    ...value('love'),
    id,
    name: id,
    description,
    actions: [],
    reflectionQuestions: [],
    connections: [],
  });
  const library = [
    made('first', 'abcdefgxy'),
    made('second', 'abcdefghx'),
    made('third', 'abcdefghz abcdefghz'),
    made('fourth', 'abcdefghz'),
    made('fifth', 'abcdefghw'),
  ];
  const result = createValueSearch(library).search('abcdefghi', null);
  expect(result.closeTo, 'one letter off, in two values').toBe('abcdefghz');
  expect(
    result.matches.map(({ value }) => value.id),
    'two letters off count less',
  ).toStrictEqual(['second', 'third', 'fourth', 'fifth', 'first']);
  expect(createValueSearch(library).search('responsbilty abcdefghi', null).matches).toStrictEqual([]);
  expect(search.search('responsbilty', null).closeTo, 'two letters off, in a long word').toBe('responsibility');
});
