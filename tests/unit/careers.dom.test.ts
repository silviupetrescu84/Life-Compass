// @vitest-environment happy-dom
import { expect, test } from 'vitest';
import { careersFor, careersNote, MIN_SHARED_VALUES } from '../../src/features/careers/careers';
import { CAREERS_SHOWN, createCareerSuggestions } from '../../src/features/careers/CareerSuggestions';
import { formatList } from '../../src/shared/text';
import { mountMyValues, value } from '../support/compass';
import { $, $$, text } from '../support/dom';
import { useFakeLayout } from '../support/fake-layout';
import { SIX_VALUE_IDS } from '../support/fixtures';

useFakeLayout();

function mountSuggestions(ids: readonly string[]) {
  const suggestions = createCareerSuggestions();
  document.body.replaceChildren(suggestions.element);
  suggestions.show(ids.map(value));
  const root = suggestions.element;
  return {
    suggestions,
    root,
    titles: () => $$(root, '.career h3').map((title) => title.textContent),
    more: () => $<HTMLButtonElement>(root, '.career-more'),
  };
}

/** Six caring values, which many careers share, more than show at first. */
const CARING = ['compassion', 'empathy', 'patience', 'kindness', 'service', 'respect'];

test('the first few careers show, each with its field, description, and the values it shares', () => {
  const { root, titles, more } = mountSuggestions(CARING);
  const matches = careersFor(CARING.map(value));
  expect(matches.length).toBeGreaterThan(CAREERS_SHOWN);
  expect(text(root, 'h2')).toBe('Careers that fit your values');
  expect(titles()).toStrictEqual(matches.slice(0, CAREERS_SHOWN).map(({ career }) => career.title));
  const first = $(root, '.career');
  expect([text(first, '.career__field'), text(first, '.career__description')]).toStrictEqual([
    matches[0]?.career.field,
    matches[0]?.career.description,
  ]);
  expect(text(first, '.career__shared')).toBe(
    `Your values: ${formatList(matches[0]?.shared.map((shared) => shared.name) ?? [])}`,
  );
  expect(text(root, '.career-suggestions__intro')).toBe(
    `Ideas to explore, each sharing at least ${MIN_SHARED_VALUES} of your values, those sharing the most first.`,
  );
  expect(text(root, '.career-suggestions__note')).toBe(careersNote);

  expect([more().textContent, more().getAttribute('aria-expanded')]).toStrictEqual([
    `Show all ${matches.length} careers`,
    'false',
  ]);
  more().click();
  expect(titles()).toHaveLength(matches.length);
  expect([more().textContent, more().getAttribute('aria-expanded')]).toStrictEqual(['Show fewer careers', 'true']);
  more().click();
  expect(titles()).toHaveLength(CAREERS_SHOWN);
});

test('a few careers need no button, and when none shares enough values it says so', () => {
  const { root, titles, more, suggestions } = mountSuggestions([
    'humor',
    'lightheartedness',
    'fun',
    'playfulness',
    'faith',
  ]);
  expect(titles()).toStrictEqual(['Comedian or comedy writer']);
  expect(more().hidden).toBe(true);
  expect(text(root, '.career__shared')).toBe('Your values: Humor, Lightheartedness, Fun, and Playfulness');
  suggestions.show(['humor', 'faith', 'awe'].map(value));
  expect(titles()).toStrictEqual([]);
  expect(text(root, '.career-suggestions__intro')).toBe(
    `None of the careers here share at least ${MIN_SHARED_VALUES} of your values yet.`,
  );
});

test('on My values, careers show before "What guides you?" while no value is open', () => {
  const { root, button } = mountMyValues(SIX_VALUE_IDS);
  const careers = $(root, '.career-suggestions');
  expect(careers.hidden).toBe(false);
  expect(careers.nextElementSibling, 'right before the invitation to open a value').toBe($(root, '.compass-detail'));
  expect(text(root, '.compass-detail h2')).toBe('What guides you?');
  button('Love').click();
  expect(careers.hidden, 'a value open shows its own notes instead').toBe(true);
});
