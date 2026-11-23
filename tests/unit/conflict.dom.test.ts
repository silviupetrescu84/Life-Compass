// @vitest-environment happy-dom
import { expect, test } from 'vitest';
import { pairKey } from '../../src/features/conflicts/conflicts';
import { CONFLICTS_STORAGE_KEY } from '../../src/shared/compass-data';
import { mountConflict } from '../support/compass';
import { $, press, text, type } from '../support/dom';
import { useFakeLayout } from '../support/fake-layout';
import { SIX_VALUE_IDS } from '../support/fixtures';
import { blockedStorage, memoryStorage, readJson } from '../support/storage';

useFakeLayout();

test('the compass offers its values to choose; the questions appear once two are chosen', () => {
  const { root, button, chosen, status, form, field } = mountConflict(SIX_VALUE_IDS);
  expect(text(root, 'h1')).toBe('Values conflict');
  expect($(root, '.compass-stage').getAttribute('aria-describedby')).toBe('conflict-instructions');
  expect(status()).toBe('Choose two values.');
  expect(form.hidden).toBe(true);

  button('Trust').click();
  expect([chosen(), status(), form.hidden]).toStrictEqual([['Trust'], 'Choose one more value.', true]);
  button('Love').click();
  expect([chosen(), status(), form.hidden]).toStrictEqual([['Love', 'Trust'], '', false]);
  expect(text(form, 'h2'), 'named in the order of the compass').toBe('Love and Trust');
  expect(text(form, 'label[for="conflict-difficult"]')).toBe('When/where do these values feel difficult to balance?');
  expect(text(form, 'label[for="conflict-honor"]')).toBe('How can you honor both?');
  expect([field('difficult').value, field('honor').value]).toStrictEqual(['', '']);
});

test('two at most: each new choice lets go of the value chosen longest ago', () => {
  const { button, chosen, status, form } = mountConflict(SIX_VALUE_IDS);
  button('Love').click();
  button('Trust').click();
  button('Courage').click();
  expect([chosen(), status()], 'Love, chosen first, goes').toStrictEqual([['Trust', 'Courage'], '']);
  expect(text(form, 'h2')).toBe('Trust and Courage');
  button('Kindness').click();
  expect(chosen(), 'then Trust').toStrictEqual(['Kindness', 'Courage']);

  button('Courage').click();
  expect([chosen(), status()], 'choosing one again lets it go').toStrictEqual([['Kindness'], 'Choose one more value.']);
  button('Honesty').click();
  button('Love').click();
  expect(chosen(), 'Kindness is now the earliest choice').toStrictEqual(['Love', 'Honesty']);
});

test('the names say they are for comparing, and the arrow keys move between them without choosing', () => {
  const { button, chosen } = mountConflict(SIX_VALUE_IDS);
  expect(button('Love').getAttribute('aria-label')).toBe('Love: choose to compare');
  button('Love').focus();
  press(button('Love'), 'ArrowRight');
  expect(document.activeElement).toBe(button('Trust'));
  expect(chosen()).toStrictEqual([]);
});

test('answers are kept for each pair, unsaved until Save, and come back when the pair is chosen again', () => {
  const storage = memoryStorage();
  const { button, field, save, saveStatus, screen, conflicts } = mountConflict(SIX_VALUE_IDS, storage);
  button('Love').click();
  button('Trust').click();
  type(field('difficult'), 'Late evenings, when work runs over');
  type(field('honor'), 'Plan one quiet evening a week');
  expect(saveStatus()).toBe('Unsaved changes to Love and Trust.');
  button('Trust').click();
  button('Courage').click();
  expect(field('difficult').value, 'another pair starts empty').toBe('');
  type(field('difficult'), 'Speaking up');
  expect(saveStatus()).toBe('Unsaved changes to Love and Trust; Love and Courage.');
  expect(storage.getItem(CONFLICTS_STORAGE_KEY)).toBe(null);

  save();
  expect(readJson(storage, CONFLICTS_STORAGE_KEY)).toStrictEqual({
    [pairKey('love', 'trust')]: {
      difficult: 'Late evenings, when work runs over',
      honor: 'Plan one quiet evening a week',
    },
    [pairKey('love', 'courage')]: { difficult: 'Speaking up', honor: '' },
  });
  expect(saveStatus()).toBe('Saved on this device. You can change these later.');
  expect(conflicts.unsavedPairs().size).toBe(0);

  screen.render([]);
  document.body.replaceChildren();
  const again = mountConflict(SIX_VALUE_IDS, storage);
  expect(again.chosen(), 'each visit starts with none chosen').toStrictEqual([]);
  again.button('Trust').click();
  again.button('Love').click();
  expect([again.field('difficult').value, again.field('honor').value]).toStrictEqual([
    'Late evenings, when work runs over',
    'Plan one quiet evening a week',
  ]);
});

test('the Save message belongs to the pair saved: the same two values keep it, another pair clears it', () => {
  const { button, chosen, save, saveStatus } = mountConflict(SIX_VALUE_IDS);
  const SAVED = 'Saved on this device. You can change these later.';
  button('Love').click();
  button('Trust').click();
  save();
  button('Love').click();
  button('Love').click();
  expect(saveStatus(), 'the same pair, chosen in another order').toBe(SAVED);
  button('Courage').click();
  expect(saveStatus(), 'Trust and Courage were not saved just now').toBe('');
  button('Courage').click();
  button('Trust').click();
  expect([chosen(), saveStatus()], 'nor is it back for the pair saved before another').toStrictEqual([
    ['Love', 'Trust'],
    '',
  ]);
});

test('Back returns to My values, and storage problems are explained', () => {
  const { root, calls } = mountConflict(SIX_VALUE_IDS);
  $(root, '.conflict-back').click();
  expect(calls.back).toBe(1);
  document.body.replaceChildren();
  const blocked = mountConflict(SIX_VALUE_IDS, blockedStorage());
  blocked.button('Love').click();
  blocked.button('Trust').click();
  expect(blocked.saveStatus()).toBe('Storage unavailable. Your answers will last for this visit only.');
});
