// @vitest-environment happy-dom
import { expect, test, vi } from 'vitest';
import { createComparePicker } from '../../src/features/compare/ComparePicker';
import { createCompareScreen } from '../../src/features/compare/CompareScreen';
import { createDoneActions } from '../../src/features/values/done-actions';
import { createValueNotes } from '../../src/features/values/values.notes';
import { useFixedToday } from '../support/clock';
import { value } from '../support/compass';
import { $, $$, text, type } from '../support/dom';
import { note } from '../support/fixtures';
import { memoryStorage, savedNotes } from '../support/storage';

useFixedToday();

/** Compare buttons for the given values, recording each comparison asked for. */
function mountPicker(...ids: string[]) {
  const onCompare = vi.fn();
  const picker = createComparePicker({ onCompare });
  const buttons = ids.map((id) => picker.buttonFor(value(id)));
  document.body.replaceChildren(picker.notice, ...buttons);
  return {
    picker,
    onCompare,
    buttons,
    labels: () => buttons.map((button) => [button.getAttribute('aria-label'), button.getAttribute('aria-pressed')]),
    notice: () => (picker.notice.hidden ? null : text(picker.notice, '[role="status"]')),
  };
}

test('a compare button picks its value, then another compares the two', () => {
  const { buttons, labels, notice, onCompare } = mountPicker('love', 'trust', 'honesty');
  expect(labels()).toStrictEqual([
    ['Compare Love with another value', 'false'],
    ['Compare Trust with another value', 'false'],
    ['Compare Honesty with another value', 'false'],
  ]);
  expect(notice()).toBe(null);

  buttons[1]?.click();
  expect(labels()).toStrictEqual([
    ['Compare Love with Trust', 'false'],
    ['Stop comparing Trust', 'true'],
    ['Compare Honesty with Trust', 'false'],
  ]);
  expect(buttons[1]?.title, 'named on hover too').toBe('Stop comparing Trust');
  expect(notice()).toBe('Choose another value to compare with Trust.');

  buttons[0]?.click();
  expect(onCompare).toHaveBeenCalledWith(value('trust'), value('love'));
  expect([notice(), labels()[1]], 'ready to compare again').toStrictEqual([
    null,
    ['Compare Trust with another value', 'false'],
  ]);
});

test('pressing the picked value again, Cancel, or cancel() stops comparing', () => {
  const { picker, buttons, notice, onCompare } = mountPicker('love', 'trust');
  buttons[0]?.click();
  buttons[0]?.click();
  expect(notice()).toBe(null);
  buttons[0]?.click();
  $(picker.notice, 'button').click();
  expect(notice()).toBe(null);
  buttons[1]?.click();
  picker.cancel();
  expect(notice()).toBe(null);
  expect(buttons.map((button) => button.getAttribute('aria-pressed'))).toStrictEqual(['false', 'false']);
  expect(onCompare).not.toHaveBeenCalled();
});

/** The compare screen for two values, recording each time it is left. */
function mountCompare(first: string, second: string, saveToAccount?: () => Promise<boolean>) {
  const storage = memoryStorage();
  const calls = { back: 0 };
  const screen = createCompareScreen(createValueNotes(storage), createDoneActions(storage), {
    onBack: () => calls.back++,
    saveToAccount,
  });
  document.body.replaceChildren(screen.element);
  screen.element.hidden = false;
  screen.show(value(first), value(second));
  const root = screen.element;
  return {
    root,
    screen,
    storage,
    calls,
    columns: () =>
      $$(root, '.compare-column').map((column) => [
        text(column, '.eyebrow'),
        text(column, 'h2'),
        text(column, '.compare-column__description'),
      ]),
  };
}

test('two values side by side, each with its category, description, actions, and notes', () => {
  const { root, columns } = mountCompare('honesty', 'kindness');
  expect(text(root, 'h1')).toBe('Honesty and Kindness');
  expect(columns()).toStrictEqual([
    ['Integrity & Character', 'Honesty', value('honesty').description],
    ['Kindness & Care', 'Kindness', value('kindness').description],
  ]);
  expect($$(root, '.compare-column').map((column) => column.getAttribute('aria-labelledby'))).toStrictEqual([
    'compare-0-title',
    'compare-1-title',
  ]);
  expect(text(root, 'label[for="compare-0-value-note-definition"]')).toBe('What Honesty means to me');
  expect(text(root, 'label[for="compare-1-value-note-definition"]')).toBe('What Kindness means to me');
  expect($$(root, '.value-panel').map((panel) => panel.getAttribute('aria-label'))).toStrictEqual([
    'Your actions and notes for Honesty',
    'Your actions and notes for Kindness',
  ]);
  const ids = $$(root, '[id]').map((element) => element.id);
  expect(
    ids.filter((id, index) => ids.indexOf(id) !== index),
    'no ID is used twice',
  ).toStrictEqual([]);
});

test('how the two values connect is said under their names, or that they are not connected', () => {
  const { root, screen } = mountCompare('honesty', 'kindness');
  expect(text(root, '.compare-connection')).toBe(
    `Potential tension: ${value('honesty').connections.find((item) => item.valueId === 'kindness')?.explanation}`,
  );
  screen.show(value('love'), value('trust'));
  expect(text(root, '.compare-connection')).toBe('Love and Trust are not directly connected.');
  expect(text(root, 'h1')).toBe('Love and Trust');
});

test('one Save keeps the notes of both values; what was done today is saved at once', () => {
  const saveToAccount = vi.fn(() => Promise.resolve(true));
  const { root, storage, calls } = mountCompare('honesty', 'kindness', saveToAccount);
  type($<HTMLTextAreaElement>(root, '#compare-0-value-note-definition'), 'Truth with care');
  type($<HTMLTextAreaElement>(root, '#compare-1-value-note-definition'), 'Gentle by default');
  expect(text(root, '.notes-save [role="status"]')).toBe('Unsaved changes to Kindness and Honesty.');
  $(root, '.notes-save button').click();
  expect(savedNotes(storage)).toStrictEqual({
    honesty: note({ definition: 'Truth with care' }),
    kindness: note({ definition: 'Gentle by default' }),
  });
  $(root, '.compare-column:last-child .done-toggle').click();
  expect(saveToAccount).toHaveBeenCalledTimes(2);
  $(root, '.compare-back').click();
  expect(calls.back).toBe(1);
});
