// @vitest-environment happy-dom
import { expect, test, vi } from 'vitest';
import type { Area } from '../../src/features/check-ins/check-ins';
import { createFriendCompareScreen } from '../../src/features/friends/FriendCompareScreen';
import type { Friend } from '../../src/shared/friends';
import { value } from '../support/compass';
import { $, $$, findByText, press, tabNamed, text } from '../support/dom';
import { useFakeLayout } from '../support/fake-layout';
import { DEFAULT_NOTE, type ValueNote } from '../../src/features/values/values.notes';
import { NO_AVERAGES, note } from '../support/fixtures';

useFakeLayout();

const ben: Friend = {
  accountId: 3,
  name: 'Ben',
  email: 'ben@example.test',
  valueIds: ['trust', 'joy', 'love', 'no-longer-a-value'],
  averages: { ...NO_AVERAGES, general: { trust: 4.5, joy: 3, love: 2 }, health: { trust: 2 } },
  notes: {
    love: note({
      definition: 'Showing up for people',
      principles: ['Call every week', 'Listen first'],
      answers: { 'love-reflection-03': 'By staying kind in the argument' },
    }),
  },
};
/** What you wrote: about Love, and nothing about Trust. */
const OWN_NOTES: Partial<Record<string, ValueNote>> = {
  love: note({
    definition: 'Choosing care',
    reflection: 'More patience at home',
    answers: { 'love-reflection-01': 'Moving house together' },
  }),
};
/** Your averages: Love and Trust in General and Health, Courage never rated. */
const OWN: Partial<Record<Area, Partial<Record<string, number>>>> = {
  general: { love: 4, trust: 3.25 },
  health: { love: 5 },
};

function mountCompare(friend: Friend = ben, ownIds = ['love', 'trust', 'courage']) {
  const onBack = vi.fn();
  const compare = createFriendCompareScreen({
    friend,
    ownValues: ownIds.map(value),
    ownAverage: (id, area) => OWN[area]?.[id],
    ownNote: (id) => OWN_NOTES[id] ?? DEFAULT_NOTE,
    onBack,
  });
  document.body.replaceChildren(compare.element);
  const root = compare.element;
  /** One side's compass: yours ("You") or the friend's, by its heading. */
  const side = (heading: string) => findByText(root, '.friend-compare__side h2', heading).parentElement!;
  return {
    compare,
    root,
    onBack,
    side,
    /** The ratings a side's compass shows, by value name. */
    ratings: (heading: string) =>
      $$(side(heading), '.compass-rating-handle').map((handle) => handle.getAttribute('aria-label')),
    /** A shared value's name on a side's compass, which chooses it. */
    name: (heading: string, valueName: string) => findByText(side(heading), 'button.compass-value', valueName),
  };
}

test('both compasses show the area chosen, and only the values both hold can be chosen', () => {
  const { root, ratings, side } = mountCompare();
  expect(text(root, 'h1')).toBe('You and Ben');
  expect(ratings('You')).toEqual(['Love: 4.0 out of 5', 'Trust: 3.3 out of 5', 'Courage: not rated yet']);
  expect(ratings('Ben'), 'values no longer in the library are left out').toEqual([
    'Trust: 4.5 out of 5',
    'Joy: 3.0 out of 5',
    'Love: 2.0 out of 5',
  ]);
  expect($(side('Ben'), '.compass-stage').getAttribute('aria-label')).toBe('Ben’s values compass');
  expect($$(side('You'), 'button.compass-value').map((name) => name.getAttribute('aria-label'))).toEqual([
    'Love: compare how you each live it',
    'Trust: compare how you each live it',
  ]);
  expect(
    $$(side('You'), '.compass-value--label').map((name) => name.textContent),
    'not shared',
  ).toEqual(['Courage']);
  expect($(side('You'), '.compass-value--label').hasAttribute('aria-pressed')).toBe(false);
  expect(text(root, '.friend-compare__shared')).toBe('Values in common: Love and Trust.');

  tabNamed(root, 'Health').click();
  expect(ratings('You')).toEqual(['Love: 5.0 out of 5', 'Trust: not rated yet', 'Courage: not rated yet']);
  expect(ratings('Ben')).toEqual(['Trust: 2.0 out of 5', 'Joy: not rated yet', 'Love: not rated yet']);
});

test('choosing a shared value marks it on both compasses and shows both averages in every area', () => {
  const { root, name } = mountCompare();
  const detail = $(root, '.friend-compare__detail');
  expect(detail.hidden).toBe(true);
  name('Ben', 'Trust').click();
  expect([name('You', 'Trust'), name('Ben', 'Trust')].map((button) => button.getAttribute('aria-pressed'))).toEqual([
    'true',
    'true',
  ]);
  expect([detail.hidden, text(detail, 'h2'), text(detail, '.friend-compare__description')]).toEqual([
    false,
    'Trust',
    value('trust').description,
  ]);
  const rows = () =>
    $$(detail, 'tbody tr').map((row) => [
      ...$$(row, 'th, td').map((cell) => cell.textContent),
      row.getAttribute('aria-current'),
    ]);
  expect($$(detail, 'thead th').map((cell) => cell.textContent)).toEqual(['Area of life', 'You', 'Ben']);
  expect(rows()).toEqual([
    ['General', '3.3', '4.5', 'true'],
    ['Relationships', 'Not rated yet', 'Not rated yet', null],
    ['Health', 'Not rated yet', '2.0', null],
    ['Work', 'Not rated yet', 'Not rated yet', null],
    ['Leisure', 'Not rated yet', 'Not rated yet', null],
  ]);
  tabNamed(root, 'Health').click();
  expect(rows()[2]?.[3], 'the area shown is marked').toBe('true');

  name('You', 'Love').click();
  expect(text(detail, 'h2'), 'another shared value takes its place').toBe('Love');
  name('You', 'Love').click();
  expect(detail.hidden, 'choosing it again lets it go').toBe(true);
  expect(name('Ben', 'Love').getAttribute('aria-pressed')).toBe('false');
});

test('what both wrote about the chosen value shows part by part, side by side, with each question either answered', () => {
  const { root, name } = mountCompare();
  name('You', 'Love').click();
  const pairs = () =>
    $$(root, '.note-pair').map((pair) => [
      text(pair, 'h4'),
      ...$$(pair, '.note-side').map(
        (side) => `${text(side, '.note-side__who')}: ${side.lastElementChild?.textContent}`,
      ),
    ]);
  expect(text(root, '.friend-compare__notes h3')).toBe('In your own words');
  expect(pairs()).toEqual([
    ['What Love means', 'You: Choosing care', 'Ben: Showing up for people'],
    ['Reflection', 'You: More patience at home', 'Ben: Nothing written yet.'],
    ['Principles', 'You: Nothing written yet.', 'Ben: Call every weekListen first'],
    [value('love').reflectionQuestions[0]?.text, 'You: Moving house together', 'Ben: Nothing written yet.'],
    [value('love').reflectionQuestions[2]?.text, 'You: Nothing written yet.', 'Ben: By staying kind in the argument'],
  ]);
  expect($$(root, '.note-side__principles li').map((item) => item.textContent)).toEqual([
    'Call every week',
    'Listen first',
  ]);
  expect($$(root, '.note-side__text.is-empty'), 'nothing written is marked as such').toHaveLength(4);

  name('You', 'Trust').click();
  expect(
    pairs().map(([title]) => title),
    'neither answered a Trust question',
  ).toEqual(['What Trust means', 'Reflection', 'Principles']);
});

test('the arrow keys move between the values that can be chosen, skipping the others', () => {
  const { name } = mountCompare(ben, ['love', 'courage', 'trust']);
  name('You', 'Love').focus();
  press(name('You', 'Love'), 'ArrowRight');
  expect(document.activeElement, 'Courage is not shared').toBe(name('You', 'Trust'));
  press(name('You', 'Trust'), 'ArrowRight');
  expect(document.activeElement, 'round to the first').toBe(name('You', 'Love'));
  expect(name('You', 'Love').getAttribute('aria-pressed'), 'moving does not choose').toBe('false');
});

test('without values on either side, a compass is replaced by a note, and nothing is said to be shared', () => {
  const quiet: Friend = {
    ...ben,
    name: '',
    email: 'quiet@example.test',
    valueIds: [],
    averages: NO_AVERAGES,
    notes: {},
  };
  const { root, side, compare } = mountCompare(quiet, []);
  expect(text(root, 'h1')).toBe('You and quiet@example.test');
  expect(text(side('You'), '.friend-compare__empty')).toBe('You have not chosen your values yet.');
  expect(text(side('quiet@example.test'), '.friend-compare__empty')).toBe(
    'quiet@example.test has not chosen their values yet.',
  );
  expect(root.querySelector('.compass-stage')).toBe(null);
  expect($(root, '.friend-compare__shared').hidden).toBe(true);
  compare.disconnect();
});

test('values with none in common say so; Back returns to friends', () => {
  const { root, onBack } = mountCompare(ben, ['courage']);
  expect(text(root, '.friend-compare__shared')).toBe('No values in common yet.');
  expect(root.querySelector('button.compass-value')).toBe(null);
  $(root, '.friend-compare-back').click();
  expect(onBack).toHaveBeenCalledOnce();
});
