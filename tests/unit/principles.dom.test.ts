// @vitest-environment happy-dom
import { expect, test } from 'vitest';
import { createValueNotes, DEFAULT_NOTE, MAX_PRINCIPLES } from '../../src/features/values/values.notes';
import { noteSaveButton } from '../support/app';
import { mountMyValues, mountNotesForm, value } from '../support/compass';
import { $, $$, text, type } from '../support/dom';
import { useFakeLayout } from '../support/fake-layout';
import { memoryStorage, savedNotes } from '../support/storage';

useFakeLayout();

/** The notes form for one value, with helpers to drive its list of principles. */
function mountPrinciples(principles: readonly string[] = []) {
  const notes = createValueNotes(memoryStorage());
  notes.edit('love', { ...DEFAULT_NOTE, principles });
  const { form, onEdit } = mountNotesForm(notes);
  form.show(value('love'));
  const root = form.element;
  const newPrinciple = $<HTMLInputElement>(root, '#principle-new');
  return {
    notes,
    onEdit,
    root,
    newPrinciple,
    addButton: $<HTMLButtonElement>(root, '.principles .add-form button'),
    add: (principle: string) => {
      type(newPrinciple, principle);
      $(root, '.principles .add-form button').click();
    },
    texts: () => $$<HTMLInputElement>(root, '.principle__text').map((input) => input.value),
    field: (index: number) => $$<HTMLInputElement>(root, '.principle__text')[index]!,
    deleteButton: (index: number) => $$(root, '.principle button')[index]!,
    count: () => text(root, '.principles .list-count'),
  };
}

test('principles are added with the Add button or Enter, ignoring blanks, up to 10 per value', () => {
  const { notes, onEdit, root, newPrinciple, addButton, add, texts, count } = mountPrinciples();
  expect(text(root, '.principles h3')).toBe('Principles');
  expect(text(root, '#principles-hint')).toBe('Up to 10 guiding principles for how you live Love.');
  expect(text(root, 'label[for="principle-new"]')).toBe('New principle');
  expect(newPrinciple.getAttribute('aria-describedby')).toBe('principles-hint');
  expect(root.querySelector('.principles input[type="checkbox"]'), 'principles are not done, so no tick box').toBe(
    null,
  );
  expect(count()).toBe('0 of 10 principles');

  add('  Listen before advising  ');
  expect(texts(), 'text is trimmed').toStrictEqual(['Listen before advising']);
  expect(notes.get('love').principles).toStrictEqual(['Listen before advising']);
  expect(onEdit).toHaveBeenCalledTimes(1);
  expect(newPrinciple.value, 'ready for the next one').toBe('');
  expect(document.activeElement).toBe(newPrinciple);

  type(newPrinciple, 'Keep small promises');
  $<HTMLFormElement>(root, '.principles .add-form').requestSubmit();
  expect(texts(), 'Enter submits the form too').toStrictEqual(['Listen before advising', 'Keep small promises']);
  add('   ');
  expect(texts(), 'blank principles are ignored').toHaveLength(2);
  expect(count()).toBe('2 of 10 principles');

  for (let step = 3; step <= MAX_PRINCIPLES; step++) add(`Principle ${step}`);
  expect(texts()).toHaveLength(MAX_PRINCIPLES);
  expect([newPrinciple.disabled, addButton.disabled]).toStrictEqual([true, true]);
  expect(count()).toBe('10 of 10 principles. Delete one to add another.');
  // Even if the form were submitted anyway, an eleventh principle is not added.
  newPrinciple.disabled = false;
  type(newPrinciple, 'One too many');
  $<HTMLFormElement>(root, '.principles .add-form').requestSubmit();
  expect(notes.get('love').principles).toHaveLength(MAX_PRINCIPLES);
});

test('principles can be edited and deleted, and are never left empty', () => {
  const principles = ['Listen before advising', 'Keep small promises', 'Say thank you'];
  const { notes, texts, field, deleteButton, newPrinciple, count } = mountPrinciples(principles);
  expect(field(1).getAttribute('aria-label')).toBe('Principle 2');
  expect(deleteButton(1).getAttribute('aria-label')).toBe('Delete: Keep small promises');

  type(field(1), 'Keep every promise');
  expect(notes.get('love').principles[1]).toBe('Keep every promise');
  expect(deleteButton(1).getAttribute('aria-label')).toBe('Delete: Keep every promise');
  field(1).dispatchEvent(new Event('change'));
  type(field(1), '   ');
  field(1).dispatchEvent(new Event('change'));
  // A principle left empty gets its text back; use Delete to remove one.
  expect([field(1).value, notes.get('love').principles[1]]).toStrictEqual(['Keep every promise', 'Keep every promise']);
  expect(deleteButton(1).getAttribute('aria-label')).toBe('Delete: Keep every promise');

  deleteButton(1).click();
  expect(texts()).toStrictEqual(['Listen before advising', 'Say thank you']);
  expect(document.activeElement, 'focus moves to the next principle').toBe(field(1));
  expect(field(1).getAttribute('aria-label'), 'rows are renumbered').toBe('Principle 2');
  deleteButton(1).click();
  expect(document.activeElement, 'or to the one before').toBe(field(0));
  deleteButton(0).click();
  expect(document.activeElement, 'or to adding a new one').toBe(newPrinciple);
  expect(notes.get('love').principles).toStrictEqual([]);
  expect(count()).toBe('0 of 10 principles');
});

test('principles follow the value shown, stay unsaved across values, and save with the one Save button', () => {
  const storage = memoryStorage();
  const { root, button, notes } = mountMyValues(['love', 'trust'], storage);
  const add = (principle: string) => {
    type($<HTMLInputElement>(root, '#principle-new'), principle);
    $(root, '.principles .add-form button').click();
  };
  const texts = () => $$<HTMLInputElement>(root, '.principle__text').map((input) => input.value);
  button('Love').click();
  add('Listen before advising');
  button('Trust').click();
  expect(texts(), 'each value has its own principles').toStrictEqual([]);
  add('Keep small promises');
  button('Love').click();
  expect(texts(), 'unsaved principles survive switching').toStrictEqual(['Listen before advising']);
  expect(text(root, '.notes-save [role="status"]')).toBe('Unsaved changes to Love and Trust.');

  noteSaveButton(root).click();
  expect(savedNotes(storage).love?.principles).toStrictEqual(['Listen before advising']);
  expect(notes.unsavedIds().size).toBe(0);

  document.body.replaceChildren();
  const reloaded = mountMyValues(['love', 'trust'], storage);
  reloaded.button('Trust').click();
  expect($<HTMLInputElement>(reloaded.root, '.principle__text').value, 'saved principles come back').toBe(
    'Keep small promises',
  );
});
