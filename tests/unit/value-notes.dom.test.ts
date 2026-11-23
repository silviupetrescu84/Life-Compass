// @vitest-environment happy-dom
import { expect, test, vi } from 'vitest';
import {
  createValueNotes,
  MAX_NOTE_LENGTH,
  NOTES_STORAGE_KEY,
  type NoteField,
} from '../../src/features/values/values.notes';
import { DONE_ACTIONS_STORAGE_KEY } from '../../src/shared/compass-data';
import type { KeyValueStorage } from '../../src/shared/storage';
import { $, $$, press, selectedTab, tabNamed, text, type } from '../support/dom';
import { dailyActions } from '../../src/features/values/daily-actions';
import { averageOf, noteField as field, noteSaveButton } from '../support/app';
import { mountMyValues, mountNotesForm, value } from '../support/compass';
import { TODAY, useFixedToday } from '../support/clock';
import { useFakeLayout } from '../support/fake-layout';
import { note } from '../support/fixtures';
import { blockedStorage, memoryStorage, readJson, savedNotes } from '../support/storage';

const layout = useFakeLayout();
useFixedToday();
/** Presses the compass Save button and returns what was written to storage. */
function pressSave(root: ParentNode, storage: KeyValueStorage) {
  noteSaveButton(root).click();
  return savedNotes(storage);
}
const labelFor = (root: ParentNode, name: NoteField) => text(root, `label[for="value-note-${name}"]`);
const status = (root: ParentNode) => $(root, '.notes-save [role="status"]');
const SAVED = 'Saved on this device. You can change these later.';
const UNAVAILABLE = 'Storage unavailable. Your notes will last for this visit only.';

test("the notes form shows each value's notes and keeps edits when switching values", () => {
  const storage = memoryStorage();
  const notes = createValueNotes(storage);
  const { form, onEdit } = mountNotesForm(notes);
  expect(form.element.hidden).toBe(true);

  form.show(value('love'));
  expect(form.element.hidden).toBe(false);
  expect(form.element.querySelector('[role="slider"]'), 'ratings are set by checking in, not here').toBe(null);
  expect(labelFor(form.element, 'definition')).toBe('What Love means to me');
  expect(labelFor(form.element, 'reflection')).toBe('My reflection');
  for (const name of ['definition', 'reflection'] as const) {
    const input = field(form.element, name);
    expect(input.value).toBe('');
    expect(input.maxLength).toBe(MAX_NOTE_LENGTH);
    expect(text(document, `#${input.getAttribute('aria-describedby')}`), `${name} has a hint`).not.toBe('');
  }
  expect(
    $$(form.element, 'button').map((button) => button.textContent),
    'no Save inside a value',
  ).not.toContain('Save');

  notes.edit('love', note({ reflection: 'Sunday calls.' }));
  type(field(form.element, 'definition'), 'Choosing care.');
  expect(notes.get('love'), 'typing keeps the other fields').toStrictEqual(
    note({ definition: 'Choosing care.', reflection: 'Sunday calls.' }),
  );
  expect(onEdit).toHaveBeenCalledTimes(1);
  expect(storage.getItem(NOTES_STORAGE_KEY), 'editing alone saves nothing').toBe(null);

  form.show(value('trust'));
  expect(labelFor(form.element, 'definition')).toBe('What Trust means to me');
  expect(field(form.element, 'definition').value).toBe('');
  type(field(form.element, 'reflection'), 'Keeping promises.');

  form.show(value('love'));
  expect(field(form.element, 'definition').value, 'unsaved edits survive switching').toBe('Choosing care.');
  form.show(value('trust'));
  expect(field(form.element, 'reflection').value).toBe('Keeping promises.');
  expect(notes.unsavedIds()).toStrictEqual(new Set(['love', 'trust']));

  form.show(null);
  expect(form.element.hidden).toBe(true);
  onEdit.mockClear();
  type(field(form.element, 'definition'), 'Not recorded anywhere');
  expect(onEdit, 'a hidden form records nothing').not.toHaveBeenCalled();
  expect(notes.get('trust').definition).toBe('');
});

test("every reflection question of the value has its own answer, saved with the value's notes", () => {
  const storage = memoryStorage();
  const { root, button } = mountMyValues(['love', 'trust'], storage);
  const questions = () => $$(root, '.reflection-questions label').map((label) => label.textContent);
  const answer = (question: string) => $<HTMLTextAreaElement>(root, `#reflection-answer-${question}`);
  button('Love').click();
  expect(text(root, '#reflection-questions-title')).toBe('Questions to reflect on');
  expect(questions(), 'all of them, in order').toStrictEqual(value('love').reflectionQuestions.map((q) => q.text));
  expect(answer('love-reflection-01').maxLength).toBe(MAX_NOTE_LENGTH);

  type(field(root, 'definition'), 'Care in action');
  type(answer('love-reflection-02'), 'Asking what helps');
  expect(status(root).textContent).toBe('Unsaved changes to Love.');
  button('Trust').click();
  expect(questions()).toStrictEqual(value('trust').reflectionQuestions.map((q) => q.text));
  expect(answer('trust-reflection-02').value, "Trust's questions start unanswered").toBe('');
  type(answer('trust-reflection-01'), 'After a broken promise');
  button('Love').click();
  expect(answer('love-reflection-02').value, 'unsaved answers survive switching values').toBe('Asking what helps');

  expect(pressSave(root, storage)).toStrictEqual({
    love: note({ definition: 'Care in action', answers: { 'love-reflection-02': 'Asking what helps' } }),
    trust: note({ answers: { 'trust-reflection-01': 'After a broken promise' } }),
  });
  const reopened = mountMyValues(['love'], storage);
  reopened.button('Love').click();
  expect($<HTMLTextAreaElement>(reopened.root, '#reflection-answer-love-reflection-02').value).toBe(
    'Asking what helps',
  );
});

test('one Save outside the values saves every change and says what is unsaved', () => {
  const storage = memoryStorage();
  const { root, button, form } = mountMyValues(['love', 'trust', 'honesty'], storage);
  const saveBar = $(root, '.compass-save');
  expect(form.contains(saveBar) || $(root, '.compass-detail').contains(saveBar), 'Save is outside each value').toBe(
    false,
  );
  expect(noteSaveButton(root).textContent).toBe('Save');
  expect(status(root).textContent).toBe('');

  button('Trust').click();
  type(field(root, 'reflection'), 'Keeping promises');
  button('Love').click();
  type(field(root, 'definition'), 'Care in action');
  expect(status(root).textContent, 'values listed in compass order').toBe('Unsaved changes to Love and Trust.');
  button('Honesty').click();
  type(field(root, 'reflection'), 'Say it kindly');
  expect(status(root).textContent).toBe('Unsaved changes to Love, Trust, and Honesty.');
  expect(storage.getItem(NOTES_STORAGE_KEY)).toBe(null);

  expect(pressSave(root, storage)).toStrictEqual({
    love: note({ definition: 'Care in action' }),
    trust: note({ reflection: 'Keeping promises' }),
    honesty: note({ reflection: 'Say it kindly' }),
  });
  expect(status(root).textContent).toBe(SAVED);
  button('Honesty').click();
  expect(status(root).textContent, 'choosing the same value again keeps the saved message').toBe(SAVED);
  button('Love').click();
  expect(status(root).textContent, 'another value was not what was just saved').toBe('');

  type(field(root, 'definition'), 'Care, daily');
  expect(status(root).textContent).toBe('Unsaved changes to Love.');
  type(field(root, 'definition'), 'Care in action');
  expect(status(root).textContent, 'back to the saved text').toBe('');
  noteSaveButton(root).click();
  expect(status(root).textContent, 'saving with no changes still confirms').toBe(SAVED);

  type(field(root, 'definition'), 'Care, always');
  button('Trust').click();
  expect(status(root).textContent, 'unsaved changes are still named with another value open').toBe(
    'Unsaved changes to Love.',
  );
});

test('the Save status is announced once per change and explains storage problems', () => {
  const storage = memoryStorage();
  const { root, button } = mountMyValues(['love'], storage);
  button('Love').click();
  type(field(root, 'definition'), 'C');
  const announcement = status(root).firstChild;
  type(field(root, 'definition'), 'Care');
  expect(status(root).firstChild, 'unchanged status text is not rewritten').toBe(announcement);

  storage.full = true;
  noteSaveButton(root).click();
  expect(status(root).textContent).toBe(UNAVAILABLE);
  expect(field(root, 'definition').value, 'notes stay available for this visit').toBe('Care');
  expect(
    mountMyValues([], blockedStorage()).root.querySelector('.compass-save [role="status"]')?.textContent,
    'warned before editing',
  ).toBe(UNAVAILABLE);
});

test('choosing a compass value opens its definition and reflection', () => {
  const storage = memoryStorage();
  const { root, button, detail, pressed, form } = mountMyValues(['love', 'trust', 'honesty'], storage);
  expect(detail()).toStrictEqual([
    'What guides you?',
    'Tap or click a value on your compass to explore its meaning and describe it in your own words.',
  ]);
  expect(form.hidden).toBe(true);
  expect(root.querySelector('.compass-detail [aria-live] textarea'), 'typing is not inside the live region').toBe(null);

  button('Love').click();
  expect(detail()).toStrictEqual(['Love', value('love').description]);
  expect(pressed()).toStrictEqual(['Love']);
  expect($$(root, '.compass-spoke.is-active').length).toBe(1);
  expect(form.hidden).toBe(false);
  expect(labelFor(root, 'definition')).toBe('What Love means to me');
  type(field(root, 'definition'), 'Care in action');
  type(field(root, 'reflection'), 'More patience at home');
  expect(pressSave(root, storage)).toStrictEqual({
    love: note({ definition: 'Care in action', reflection: 'More patience at home' }),
  });

  button('Trust').click();
  expect(pressed()).toStrictEqual(['Trust']);
  expect(field(root, 'definition').value).toBe('');
  button('Love').click();
  expect(field(root, 'definition').value).toBe('Care in action');
  expect(field(root, 'reflection').value).toBe('More patience at home');
});

test('arrow, Home, and End keys move between values and their notes', () => {
  const storage = memoryStorage();
  const seed = createValueNotes(storage);
  seed.edit('honesty', note({ reflection: 'Say the hard thing kindly' }));
  seed.save();
  const { root, button, pressed } = mountMyValues(['love', 'trust', 'honesty'], storage);
  const [love, trust, honesty] = [button('Love'), button('Trust'), button('Honesty')];
  const moves: [from: HTMLElement, key: string, to: HTMLElement][] = [
    [love, 'ArrowRight', trust],
    [trust, 'ArrowDown', honesty],
    [honesty, 'ArrowRight', love],
    [love, 'ArrowLeft', honesty],
    [honesty, 'ArrowUp', trust],
    [trust, 'End', honesty],
    [honesty, 'Home', love],
  ];
  for (const [from, key, to] of moves) {
    from.focus();
    press(from, key);
    expect(document.activeElement, key).toBe(to);
    expect(pressed(), key).toStrictEqual([to.textContent]);
  }
  press(love, 'End');
  expect(field(root, 'reflection').value).toBe('Say the hard thing kindly');
  press(honesty, 'a');
  expect(pressed(), 'other keys are ignored').toStrictEqual(['Honesty']);
});

test('resizing redraws the compass but keeps the open value, its notes, and focus', () => {
  const { screen, root, button, pressed } = mountMyValues(['love', 'trust']);
  button('Trust').click();
  type(field(root, 'definition'), 'Reliability');
  const before = button('Trust');
  before.focus();
  layout.resize(640);
  expect(button('Trust'), 'same width does not redraw').toBe(before);

  layout.resize(600);
  expect(button('Trust'), 'new width redraws').not.toBe(before);
  expect(document.activeElement, 'focus follows the redrawn value').toBe(button('Trust'));
  expect(pressed()).toStrictEqual(['Trust']);
  expect(field(root, 'definition').value).toBe('Reliability');

  field(root, 'definition').focus();
  layout.resize(580);
  expect(document.activeElement, 'typing focus is not stolen').toBe(field(root, 'definition'));

  screen.element.hidden = true;
  const hiddenButton = button('Trust');
  layout.resize(560);
  expect(button('Trust'), 'hidden compass does not redraw').toBe(hiddenButton);
});

test('a compass that is hidden or not laid out yet waits to draw until it can', () => {
  const { screen, button, findButton, form } = mountMyValues(['love']);
  screen.element.hidden = true;
  screen.render([value('love'), value('trust')]);
  expect(findButton('Trust'), 'hidden compass is not drawn').toBe(undefined);

  screen.element.hidden = false;
  layout.width = 0;
  screen.render([value('love'), value('trust')]);
  expect(findButton('Trust'), 'not laid out yet').toBe(undefined);
  layout.resize(640);
  button('Trust').click();
  expect(form.hidden).toBe(false);
});

test('re-rendering keeps the open value only while it is still on the compass', () => {
  const { screen, button, detail, pressed, form } = mountMyValues(['love', 'trust']);
  button('Trust').click();
  screen.render([value('love'), value('trust'), value('honesty')]);
  expect(pressed()).toStrictEqual(['Trust']);
  expect(form.hidden).toBe(false);
  screen.render([value('love')]);
  expect(pressed()).toStrictEqual([]);
  expect(detail()[0]).toBe('What guides you?');
  expect(form.hidden).toBe(true);
});

test("an open value's magnifying glass explores its connections, closing the Start again confirmation", () => {
  const { root, calls, button } = mountMyValues(['love', 'trust']);
  const magnifiers = () => $$(root, '.compass-detail .connections-button');
  expect(magnifiers(), 'only once a value is open').toStrictEqual([]);
  button('Love').click();
  button('Trust').click();
  expect(
    magnifiers().map((magnifier) => magnifier.getAttribute('aria-label')),
    'one, for the open value',
  ).toStrictEqual(['Explore how Trust connects with other values']);
  $(root, '.restart-button').click();
  magnifiers()[0]?.click();
  expect(calls.connections).toStrictEqual(['trust']);
  expect($(root, '#restart-confirmation').hidden).toBe(true);
});

test('check-in, values conflict, explore, and start-again controls close the confirmation and hide notes after reset', () => {
  const { root, calls, button, detail, form } = mountMyValues(['love']);
  const restart = $<HTMLButtonElement>(root, '.restart-button');
  const confirmation = $(root, '#restart-confirmation');
  expect(confirmation.textContent ?? '').toMatch(
    /check-ins, the actions you did, definitions, reflections, principles, answers to questions, and values conflicts/,
  );

  restart.click();
  expect(confirmation.hidden).toBe(false);
  expect(restart.getAttribute('aria-expanded')).toBe('true');
  expect(document.activeElement, 'focus moves to cancel').toBe($(root, '.cancel-restart'));
  press(confirmation, 'Enter');
  expect(confirmation.hidden).toBe(false);
  press(confirmation, 'Escape');
  expect(confirmation.hidden).toBe(true);
  expect(document.activeElement, 'focus returns to start again').toBe(restart);

  restart.click();
  $(root, '.cancel-restart').click();
  expect(confirmation.hidden).toBe(true);
  expect(restart.getAttribute('aria-expanded')).toBe('false');

  restart.click();
  $(root, '.explore-button').click();
  expect(calls.explore).toBe(1);
  expect(confirmation.hidden).toBe(true);
  restart.click();
  $(root, '.check-in-button').click();
  expect(calls.checkIn).toBe(1);
  expect(confirmation.hidden).toBe(true);
  restart.click();
  const conflict = $(root, '.conflict-button');
  expect([conflict.textContent, conflict.previousElementSibling], 'right after Check in').toStrictEqual([
    'Values conflict',
    $(root, '.check-in-button'),
  ]);
  conflict.click();
  expect(calls.conflict).toBe(1);
  expect(confirmation.hidden).toBe(true);

  button('Love').click();
  restart.click();
  $(root, '.confirm-restart').click();
  expect(calls.reset).toBe(1);
  expect(form.hidden).toBe(true);
  expect(detail()[0]).toBe('What guides you?');
});

test("My values shows each value's average rating in an area, to one decimal, and it cannot be changed there", () => {
  const storage = memoryStorage();
  const { root, checkIns, screen } = mountMyValues(['love', 'trust', 'honesty'], storage);
  expect(selectedTab(root), 'General first').toBe('General');
  expect(averageOf(root, 'Love'), 'before any check-in').toBe('–');
  expect($(root, '.compass-rating-handle').getAttribute('aria-label')).toBe('Love: not rated yet');

  for (const [day, love, trust] of [
    ['2026-11-19', 5, 2],
    ['2026-11-20', 4, 3],
  ] as const) {
    checkIns.edit(day, 'general', { love, trust });
    checkIns.save();
  }
  checkIns.edit('2026-11-20', 'health', { love: 1 });
  checkIns.save();
  checkIns.edit('2026-11-21', 'general', { love: 1 });
  screen.render([value('love'), value('trust'), value('honesty')]);
  expect(averageOf(root, 'Love'), 'unsaved check-ins do not count').toBe('4.5');
  expect(averageOf(root, 'Trust')).toBe('2.5');
  expect(averageOf(root, 'Honesty'), 'a value never rated').toBe('–');
  const love = $(root, '.compass-rating-handle');
  expect([love.getAttribute('role'), love.getAttribute('aria-label')]).toStrictEqual(['img', 'Love: 4.5 out of 5']);
  expect(love.hasAttribute('tabindex'), 'not focusable').toBe(false);
  expect(root.querySelector('[role="slider"]')).toBe(null);

  press(love, 'ArrowUp');
  $(root, '.compass-ring').dispatchEvent(new MouseEvent('click', { clientX: 320, clientY: 100, bubbles: true }));
  expect(averageOf(root, 'Love'), 'keys and clicks change nothing').toBe('4.5');
  expect(checkIns.unsaved()).toStrictEqual([['2026-11-21', ['general']]]);
  expect($(root, '.compass-svg').classList.contains('compass-svg--readonly')).toBe(true);

  const panel = $(root, '[role="tabpanel"]');
  expect(panel.contains(love), 'the tabs switch the compass').toBe(true);
  tabNamed(root, 'Health').click();
  expect([averageOf(root, 'Love'), averageOf(root, 'Trust')]).toStrictEqual(['1.0', '–']);
  expect(panel.getAttribute('aria-labelledby')).toBe(tabNamed(root, 'Health').id);
  tabNamed(root, 'Work').click();
  expect(averageOf(root, 'Love'), 'an area never checked in').toBe('–');
  screen.render([value('love'), value('trust'), value('honesty')]);
  expect(selectedTab(root), 'the area stays while coming and going').toBe('Work');
});

/** Today's suggestions and actions in the open value's panel. */
function todayActions(root: ParentNode) {
  return {
    suggestions: () => $$(root, '.daily-actions__suggestions li > span').map((item) => item.textContent),
    toggle: (index: number) => $$<HTMLButtonElement>(root, '.done-toggle')[index]!,
    done: () => $$(root, '.done-today li > span').map((item) => item.textContent),
    remove: (action: string) => $(root, `.done-today button[aria-label="Remove: ${action}"]`).click(),
    add: (action: string) => {
      type($<HTMLInputElement>(root, '#done-action-new'), action);
      $(root, '.daily-actions .add-form button').click();
    },
    count: () => text(root, '.daily-actions .list-count'),
  };
}

test("an open value suggests three of its actions for today, above See evolution, by the device's date", () => {
  const { root, button, screen } = mountMyValues(['love', 'trust']);
  const section = $(root, '.daily-actions');
  const { suggestions } = todayActions(root);
  expect(section.hidden, 'no value open yet').toBe(true);

  button('Love').click();
  expect(section.hidden).toBe(false);
  expect(text(section, 'h3')).toBe('Actions that support this value that you can do today:');
  expect(section.getAttribute('aria-labelledby')).toBe($(section, 'h3').id);
  expect(suggestions()).toStrictEqual(dailyActions(value('love'), TODAY));
  expect(suggestions()).toHaveLength(3);
  expect(
    section.compareDocumentPosition($(root, '.evolution-button')) & Node.DOCUMENT_POSITION_FOLLOWING,
    'above See evolution',
  ).toBeTruthy();
  button('Trust').click();
  expect(suggestions()).toStrictEqual(dailyActions(value('trust'), TODAY));

  document.body.replaceChildren();
  const again = mountMyValues(['love', 'trust']);
  again.button('Love').click();
  expect(todayActions(again.root).suggestions(), 'the same all day, signed in or not').toStrictEqual(
    dailyActions(value('love'), TODAY),
  );
  vi.setSystemTime(new Date(2026, 10, 22, 9));
  again.button('Trust').click();
  again.button('Love').click();
  const tomorrow = todayActions(again.root).suggestions();
  expect(tomorrow, "tomorrow's choice").toStrictEqual(dailyActions(value('love'), '2026-11-22'));
  expect(tomorrow).not.toStrictEqual(dailyActions(value('love'), TODAY));

  again.screen.render([value('trust')]);
  expect($(again.root, '.daily-actions').hidden, 'hidden once the open value leaves the compass').toBe(true);
  expect(screen.element.isConnected).toBe(false);
});

test('a checkmark or the form records what was done today, up to 5, saved at once; Remove takes one off', () => {
  const storage = memoryStorage();
  const saveToAccount = vi.fn(() => Promise.resolve(true));
  const { root, button, doneActions } = mountMyValues(['love', 'trust'], storage, { saveToAccount });
  const { suggestions, toggle, done, remove, add, count } = todayActions(root);
  button('Love').click();
  const [first, second, third] = suggestions() as [string, string, string];
  expect([toggle(0).getAttribute('aria-pressed'), toggle(0).getAttribute('aria-label')]).toStrictEqual([
    'false',
    `Done today: ${first}`,
  ]);
  expect([text(root, '.daily-actions h4'), done(), count()]).toStrictEqual([
    'What you did today',
    [],
    '0 of 5 actions today',
  ]);
  expect(text(root, 'label[for="done-action-new"]')).toBe('Something else you did today');

  toggle(0).click();
  expect(toggle(0).getAttribute('aria-pressed')).toBe('true');
  expect(done()).toStrictEqual([first]);
  expect(readJson(storage, DONE_ACTIONS_STORAGE_KEY), 'saved at once').toStrictEqual({ [TODAY]: { love: [first] } });
  expect(saveToAccount, 'and sent to the account').toHaveBeenCalledOnce();
  add('  Called my sister ');
  expect(done()).toStrictEqual([first, 'Called my sister']);
  expect(count()).toBe('2 of 5 actions today');
  toggle(0).click();
  expect([toggle(0).getAttribute('aria-pressed'), done()], 'ticking again takes it off').toStrictEqual([
    'false',
    ['Called my sister'],
  ]);
  remove('Called my sister');
  expect(done()).toStrictEqual([]);
  expect(saveToAccount).toHaveBeenCalledTimes(4);

  toggle(0).click();
  toggle(1).click();
  for (const action of ['Cooked dinner', 'Wrote a card', 'Listened']) add(action);
  expect(done()).toStrictEqual([first, second, 'Cooked dinner', 'Wrote a card', 'Listened']);
  expect(count()).toBe('5 of 5 actions today. Remove one to add another.');
  expect($<HTMLInputElement>(root, '#done-action-new').disabled).toBe(true);
  expect([toggle(0).disabled, toggle(2).disabled], 'a full day can take one off, not another on').toStrictEqual([
    false,
    true,
  ]);
  expect(third).not.toBe(first);
  remove('Listened');
  expect(toggle(2).disabled).toBe(false);

  button('Trust').click();
  expect(done(), 'each value has its own').toStrictEqual([]);
  document.body.replaceChildren();
  const reloaded = mountMyValues(['love'], storage);
  reloaded.button('Love').click();
  expect(todayActions(reloaded.root).done(), 'kept after a reload').toHaveLength(4);
  vi.setSystemTime(new Date(2026, 10, 22, 9));
  reloaded.button('Love').click();
  expect(todayActions(reloaded.root).done(), 'a new day starts empty').toStrictEqual([]);
  expect(doneActions.forDay(TODAY, 'love'), 'yesterday is kept').toHaveLength(4);
});
