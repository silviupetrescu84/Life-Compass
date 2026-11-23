// @vitest-environment happy-dom
import { expect, test, vi } from 'vitest';
import { createValueScreen } from '../../src/features/compass/ValueScreen';
import { dailyActions } from '../../src/features/values/daily-actions';
import { createDoneActions } from '../../src/features/values/done-actions';
import { createValueNotes } from '../../src/features/values/values.notes';
import { DONE_ACTIONS_STORAGE_KEY } from '../../src/shared/compass-data';
import type { KeyValueStorage } from '../../src/shared/storage';
import { TODAY, useFixedToday } from '../support/clock';
import { mountMyValues, value } from '../support/compass';
import { $, $$, findByText, text, type } from '../support/dom';
import { useFakeLayout } from '../support/fake-layout';
import { note } from '../support/fixtures';
import { memoryStorage, readJson, savedNotes } from '../support/storage';

useFakeLayout();
useFixedToday();

/** Shows the screen of the value `id`, recording where it leads. */
function mountValueScreen(
  id: string,
  storage: KeyValueStorage = memoryStorage(),
  saveToAccount?: () => Promise<boolean>,
) {
  const calls = { back: 0, connections: [] as string[] };
  const screen = createValueScreen(createValueNotes(storage), createDoneActions(storage), {
    onBack: () => calls.back++,
    onConnections: (shown) => calls.connections.push(shown.id),
    saveToAccount,
  });
  document.body.append(screen.element);
  screen.element.hidden = false;
  screen.show(value(id));
  const root = screen.element;
  return {
    screen,
    root,
    calls,
    field: (id: string) => $<HTMLInputElement | HTMLTextAreaElement>(root, `#value-screen-${id}`),
    status: () => text(root, '.notes-save [role="status"]'),
    save: () => $(root, '.notes-save button').click(),
  };
}

test('a value that is not chosen shows its category, description, actions for today, notes, and questions', () => {
  const { root } = mountValueScreen('kindness');
  expect([text(root, '.eyebrow'), text(root, 'h1'), text(root, '.introduction__description')]).toStrictEqual([
    'Kindness & Care',
    'Kindness',
    value('kindness').description,
  ]);
  expect($$(root, '.daily-actions__suggestions li')).toHaveLength(3);
  expect(text(root, 'label[for="value-screen-value-note-definition"]')).toBe('What Kindness means to me');
  expect(text(root, '#value-screen-principles-title')).toBe('Principles');
  expect($$(root, '.reflection-questions label').map((label) => label.textContent)).toStrictEqual(
    value('kindness').reflectionQuestions.map((question) => question.text),
  );
});

test('its notes, principles, and answers are saved with Save; what was done today is saved at once', () => {
  const storage = memoryStorage();
  const saveToAccount = vi.fn(() => Promise.resolve(true));
  const { root, field, status, save } = mountValueScreen('kindness', storage, saveToAccount);
  type(field('value-note-definition'), 'Gentle by default');
  type(field('reflection-answer-kindness-reflection-03'), 'When I am tired');
  type(field('principle-new'), 'Start with the person in front of me');
  $(root, '#value-screen-principle-new').closest('form')?.requestSubmit();
  expect(status()).toBe('Unsaved changes to Kindness.');

  save();
  expect(savedNotes(storage)).toStrictEqual({
    kindness: note({
      definition: 'Gentle by default',
      principles: ['Start with the person in front of me'],
      answers: { 'kindness-reflection-03': 'When I am tired' },
    }),
  });
  expect(saveToAccount, 'saved to the account too').toHaveBeenCalledTimes(1);

  $(root, '.done-toggle').click();
  expect(readJson(storage, DONE_ACTIONS_STORAGE_KEY)).toStrictEqual({
    [TODAY]: { kindness: [dailyActions(value('kindness'), TODAY)[0]] },
  });
  expect(saveToAccount).toHaveBeenCalledTimes(2);
});

test('Explore connections and Back lead on; the screen shows the value it was last given', () => {
  const { root, screen, calls } = mountValueScreen('kindness');
  findByText(root, 'button', 'Explore connections').click();
  $(root, '.value-screen-back').click();
  screen.show(value('trust'));
  findByText(root, 'button', 'Explore connections').click();
  expect(calls).toStrictEqual({ back: 1, connections: ['kindness', 'trust'] });
  expect(text(root, 'h1')).toBe('Trust');
});

test('its element IDs differ from those of My values, which shows the same parts', () => {
  const { button } = mountMyValues(['love']);
  button('Love').click();
  mountValueScreen('love');
  const ids = $$(document.body, '[id]').map((element) => element.id);
  expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toStrictEqual([]);
});
