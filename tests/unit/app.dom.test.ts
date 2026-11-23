// @vitest-environment happy-dom
import { expect, test, vi } from 'vitest';
import { NOTES_STORAGE_KEY } from '../../src/features/values/values.notes';
import { CORE_STORAGE_KEY, SELECTION_STORAGE_KEY } from '../../src/features/values/values.state';
import { CHECK_INS_STORAGE_KEY, CONFLICTS_STORAGE_KEY } from '../../src/shared/compass-data';
import { averageOf, CONTINUE_BUTTON, mountApp, rate, ratingOf, SIX_VALUES, type AppDriver } from '../support/app';
import { TODAY, useFixedToday } from '../support/clock';
import { $, $$, findByText, selectedTab, tabNamed, type } from '../support/dom';
import { value } from '../support/compass';
import { rankValues, shuffledExploratory, type Answered } from '../../src/features/quiz/quiz';
import { QUESTIONS } from '../../src/features/quiz/quiz.data';
import { values } from '../../src/features/values/values.data';
import { useFakeLayout } from '../support/fake-layout';
import { note } from '../support/fixtures';
import { readJson } from '../support/storage';

const layout = useFakeLayout();
useFixedToday();
const CHECK_IN = 'How did you live your values?';
const MY_VALUES = 'My values';
const EXPLORE = 'What matters most to you?';
const notesStatus = (app: AppDriver) => app.text('.notes-save [role="status"]');
const checkInStatus = (app: AppDriver) => app.text('.check-in-save [role="status"]');
/** The names on the value cards shown, in page order. */
const visibleCards = (app: AppDriver) =>
  $$(app.root, '.value-card-item:not([hidden]) .value-card__name').map((name) => name.textContent);

test("after choosing values comes today's check-in; My values shows the averages and notes; both survive a reload", () => {
  let app = mountApp();
  app.chooseCoreValues(...SIX_VALUES);
  expect(app.view()).toStrictEqual([CHECK_IN]);
  expect($(app.root, '.check-in-screen').querySelector('textarea'), 'no notes on the check-in').toBe(null);
  rate(app.root, 'Love', 4);
  app.saveCheckIn();
  expect(readJson(window.localStorage, CHECK_INS_STORAGE_KEY)).toMatchObject({
    [TODAY]: { general: { love: 4, trust: 5 } },
  });
  expect(selectedTab(app.root), 'on to the next area').toBe('Relationships');

  app.myValues();
  expect(app.view()).toStrictEqual([MY_VALUES]);
  expect(averageOf(app.root, 'Love')).toBe('4.0');
  expect(averageOf(app.root, 'Trust')).toBe('5.0');
  app.write('Love', {
    definition: 'Choosing care, even when it is hard.',
    reflection: 'I want to listen more at home.',
  });
  app.write('Trust', { reflection: 'Keeping small promises.' });
  app.save();
  type(app.field('definition'), 'Typed but never saved');

  app = mountApp();
  expect(app.view(), "a returning visitor starts at today's check-in").toStrictEqual([CHECK_IN]);
  expect(selectedTab(app.root), 'at the first area still to do').toBe('Relationships');
  tabNamed(app.root, 'General').click();
  expect(ratingOf(app.root, 'Love')).toBe(4);
  app.myValues();
  expect(averageOf(app.root, 'Love')).toBe('4.0');
  app.open('Love');
  expect(app.field('definition').value).toBe('Choosing care, even when it is hard.');
  expect(app.field('reflection').value).toBe('I want to listen more at home.');
  app.open('Trust');
  expect(app.field('definition').value, 'unsaved text does not survive a reload').toBe('');
  expect(app.field('reflection').value).toBe('Keeping small promises.');
  app.checkIn();
  expect(app.view()).toStrictEqual([CHECK_IN]);
});

test('the averages on My values follow every check-in, including earlier days', () => {
  const app = mountApp();
  app.chooseCoreValues(...SIX_VALUES);
  rate(app.root, 'Love', 2);
  app.saveCheckIn();
  $(app.root, '.calendar__day[data-day="2026-11-20"]').click();
  rate(app.root, 'Love', 5);
  rate(app.root, 'Trust', 3);
  app.saveCheckIn();
  $(app.root, '.calendar__day[data-day="2026-11-19"]').click();
  rate(app.root, 'Love', 1);
  expect(checkInStatus(app), 'an unsaved day does not count yet').toBe(
    'Unsaved changes to General on Thursday 19 November.',
  );

  app.myValues();
  expect([averageOf(app.root, 'Love'), averageOf(app.root, 'Trust')]).toStrictEqual(['3.5', '4.0']);
  app.checkIn();
  expect(app.text('.check-in-day'), 'back at today').toBe('Today, Saturday 21 November');
  expect(checkInStatus(app)).toBe('Unsaved changes to General on Thursday 19 November.');
  app.saveCheckIn();
  app.myValues();
  expect(averageOf(app.root, 'Love'), '(2 + 5 + 1) / 3').toBe('2.7');
});

test("a value's evolution opens from My values; the arrows step through values, and Back opens the one shown", () => {
  const app = mountApp();
  app.chooseCoreValues(...SIX_VALUES);
  rate(app.root, 'Love', 3);
  app.saveCheckIn();
  app.myValues();
  app.write('Love', { definition: 'Care in action' });
  app.click('.evolution-button');
  expect(app.view()).toStrictEqual(['Love over time']);
  expect($$(app.root, '.evolution-point').map((point) => point.getAttribute('aria-label'))).toStrictEqual([
    'Saturday 21 November: 3. Show this day.',
  ]);
  app.click('.value-step[data-step="1"]');
  expect(app.view(), 'the arrows step through the six values').toStrictEqual(['Trust over time']);
  app.click('.value-step[data-step="-1"]');
  app.click('.evolution-back');
  expect(app.view()).toStrictEqual([MY_VALUES]);
  expect(app.field('definition').value, 'the same value is still open, unsaved notes and all').toBe('Care in action');
  app.click('.evolution-button');
  app.click('.value-step[data-step="1"]');
  app.click('.evolution-back');
  expect(app.text('.compass-detail h2'), 'Back opens the value shown last').toBe('Trust');
});

test('Values conflict opens from My values; what is written for a pair is saved, and Start again clears it', () => {
  const app = mountApp();
  app.chooseCoreValues(...SIX_VALUES);
  app.myValues();
  app.click('.conflict-button');
  expect(app.view()).toStrictEqual(['Values conflict']);
  findByText(app.root, '.conflict-screen button.compass-value', 'Love').click();
  findByText(app.root, '.conflict-screen button.compass-value', 'Courage').click();
  type($<HTMLTextAreaElement>(app.root, '#conflict-difficult'), 'When I need to say something hard');
  app.click('.conflict-save button');
  expect(readJson(window.localStorage, CONFLICTS_STORAGE_KEY)).toStrictEqual({
    'courage+love': { difficult: 'When I need to say something hard', honor: '' },
  });
  app.click('.conflict-back');
  expect(app.view()).toStrictEqual([MY_VALUES]);

  app.click('.restart-button');
  app.click('.confirm-restart');
  expect(window.localStorage.getItem(CONFLICTS_STORAGE_KEY)).toBe(null);
});

test('connections open from a value card or from My values, and Back returns to where they were opened', () => {
  const app = mountApp();
  const explore = (name: string) => app.click(`[aria-label="Explore how ${name} connects with other values"]`);
  explore('Honesty');
  expect(app.view()).toStrictEqual(['Honesty']);
  expect($(app.root, '.selection-bar').hidden, 'the selection bar is for choosing values').toBe(true);
  expect(app.text('.connections-back')).toBe('Back to choosing values');
  findByText(app.root, '.connection-node', 'Trust').click();
  expect(app.view()).toStrictEqual(['Trust']);
  app.click('.connections-back');
  expect(app.view()).toStrictEqual([EXPLORE]);

  app.chooseCoreValues(...SIX_VALUES);
  app.myValues();
  app.write('Love', { definition: 'Care in action' });
  app.click('.compass-detail .connections-button');
  expect(app.view()).toStrictEqual(['Love']);
  expect(app.text('.connections-back')).toBe('Back to My values');
  findByText(app.root, '.connection-node', 'Compassion').click();
  app.click('.connections-back');
  expect(app.view()).toStrictEqual([MY_VALUES]);
  expect(app.text('.compass-detail h2'), 'with the value they were opened from').toBe('Love');
  expect(app.field('definition').value, 'and its unsaved notes').toBe('Care in action');
});

test("a value card's eye opens everything about the value; what is saved there stays with it once chosen", () => {
  const app = mountApp();
  app.click('[aria-label="See everything about Love"]');
  expect(app.view()).toStrictEqual(['Love']);
  expect($(app.root, '.selection-bar').hidden, 'the selection bar is for choosing values').toBe(true);
  type($<HTMLTextAreaElement>(app.root, '#value-screen-value-note-definition'), 'Care in action');
  app.click('.value-screen .notes-save button');
  findByText(app.root, '.value-screen button', 'Explore connections').click();
  expect(app.view()).toStrictEqual(['Love']);
  expect(app.text('.connections-back')).toBe('Back to Love');
  app.click('.connections-back');
  expect(app.text('.value-screen h1'), 'back on the screen of the value').toBe('Love');
  app.click('.value-screen-back');
  expect(app.view()).toStrictEqual([EXPLORE]);

  app.chooseCoreValues(...SIX_VALUES);
  app.myValues();
  app.open('Love');
  expect(app.field('definition').value).toBe('Care in action');
});

test('two values are compared from their cards, and Start again stops a comparison waiting for a second', () => {
  const app = mountApp();
  const notice = $(app.root, '.compare-notice');
  app.click('[aria-label="Compare Honesty with another value"]');
  expect([notice.hidden, $(app.root, '.selection-bar').contains(notice)]).toStrictEqual([false, true]);
  app.click('[aria-label="Compare Kindness with Honesty"]');
  expect(app.view()).toStrictEqual(['Honesty and Kindness']);
  expect($(app.root, '.selection-bar').hidden).toBe(true);
  app.click('.compare-back');
  expect(app.view()).toStrictEqual([EXPLORE]);
  expect(notice.hidden, 'the comparison is done').toBe(true);

  app.click('[aria-label="Compare Love with another value"]');
  app.chooseCoreValues(...SIX_VALUES);
  app.myValues();
  app.click('.restart-button');
  app.click('.confirm-restart');
  expect(app.view()).toStrictEqual([EXPLORE]);
  expect(notice.hidden).toBe(true);
});

test("changing a value after checking in every area today asks for today's check-in again", () => {
  const app = mountApp();
  app.chooseCoreValues(...SIX_VALUES);
  for (let area = 0; area < 5; area++) app.saveCheckIn();
  expect(app.text('.check-in-save [role="status"]')).toBe('Saved on this device. You can change these later.');
  app.myValues();
  app.explore();
  app.toggle('Courage', 'Intimacy');
  app.continueToCheckIn();
  expect(selectedTab(app.root)).toBe('General');
  expect(checkInStatus(app)).toBe('General is not checked in today yet.');
  expect($$(app.root, '[role="tab"].is-done')).toStrictEqual([]);
});

/** My values for six values, where Love has an unsaved definition. */
function compassWithLoveNote() {
  const app = mountApp();
  app.chooseCoreValues(...SIX_VALUES);
  app.myValues();
  app.write('Love', { definition: 'Care in action' });
  return app;
}

function expectLoveNote(app: AppDriver): void {
  app.open('Love');
  expect(app.field('definition').value).toBe('Care in action');
}

test('unsaved notes survive switching values and visiting Explore, then one Save stores them all', () => {
  const app = compassWithLoveNote();
  app.write('Trust', { reflection: 'Keep promises' });
  app.explore();
  app.continueToCheckIn();
  app.myValues();
  expect(notesStatus(app)).toBe('Unsaved changes to Love and Trust.');
  expectLoveNote(app);
  expect(window.localStorage.getItem(NOTES_STORAGE_KEY)).toBe(null);

  app.save();
  expect(readJson(window.localStorage, NOTES_STORAGE_KEY)).toStrictEqual({
    love: note({ definition: 'Care in action' }),
    trust: note({ reflection: 'Keep promises' }),
  });
});

test('notes are kept when a value leaves the compass and return when it is chosen again', () => {
  const app = compassWithLoveNote();
  app.save();

  const checkInNames = () => $$(app.root, '.check-in-screen .compass-value').map((name) => name.textContent);
  app.explore();
  app.chooseCoreValues('Love', 'Joy');
  expect(checkInNames()).toStrictEqual(['Trust', 'Kindness', 'Patience', 'Honesty', 'Courage', 'Joy']);
  expect(window.localStorage.getItem(NOTES_STORAGE_KEY) ?? '').toMatch(/Care in action/);

  app.myValues();
  app.explore();
  app.chooseCoreValues('Joy', 'Love');
  app.myValues();
  expectLoveNote(app);
});

test('starting again clears values, check-ins, and notes but leaves other sites\u2019 data alone', () => {
  window.localStorage.setItem('unrelated-key', 'keep');
  const app = mountApp();
  app.chooseCoreValues(...SIX_VALUES);
  rate(app.root, 'Trust', 2);
  app.saveCheckIn();
  rate(app.root, 'Love', 1);
  app.myValues();
  app.write('Love', { definition: 'Care' });
  app.save();
  app.write('Trust', { definition: 'Not saved' });
  app.click('.restart-button');
  app.click('.confirm-restart');

  expect(app.view()).toStrictEqual([EXPLORE]);
  expect(app.text('.selection-count')).toBe('0 of 6 values selected');
  for (const key of [NOTES_STORAGE_KEY, SELECTION_STORAGE_KEY, CORE_STORAGE_KEY, CHECK_INS_STORAGE_KEY])
    expect(window.localStorage.getItem(key), key).toBe(null);
  expect(window.localStorage.getItem('unrelated-key')).toBe('keep');
  expect(mountApp().view()).toStrictEqual([EXPLORE]);
  document.body.replaceChildren(app.root);
  app.chooseCoreValues(...SIX_VALUES);
  expect([ratingOf(app.root, 'Trust'), ratingOf(app.root, 'Love')], 'unsaved ratings are cleared too').toStrictEqual([
    5, 5,
  ]);
  expect(checkInStatus(app)).toBe('General is not checked in today yet.');
  app.myValues();
  expect(averageOf(app.root, 'Trust')).toBe('–');
  app.open('Trust');
  expect(app.field('definition').value, 'unsaved notes are cleared too').toBe('');
  expect(notesStatus(app)).toBe('');
});

test('the values quiz chooses six values in place of any chosen before, then returns to choosing them', () => {
  // Always the first option: the quiz file's order of questions, and the first of any tie.
  vi.spyOn(Math, 'random').mockReturnValue(0);
  const app = mountApp();
  app.toggle('Joy');
  expect(app.text('.quiz-button')).toBe('Take the values quiz');
  app.click('.quiz-button');
  expect(app.view()).toStrictEqual(['Discover what matters to you']);
  expect($(app.root, '.selection-bar').hidden, 'no selection bar during the quiz').toBe(true);

  const given: Answered[] = [];
  const answerFirst = () => {
    const asked = QUESTIONS.find(({ question }) => question === app.text('.quiz-current'))!;
    given.push({ question: asked, answer: asked.options[0]! });
    app.click('.quiz-answer');
  };
  const opening = shuffledExploratory(() => 0)[0]!;
  findByText(app.root, '.quiz-question', opening.question).click();
  given.push({ question: opening, answer: opening.options[0]! });
  app.click('.quiz-answers:not([hidden]) .quiz-answer');
  for (let step = 2; step <= 5; step++) answerFirst();

  const suggested = rankValues(given);
  expect(app.view()).toStrictEqual([EXPLORE]);
  expect(app.text('.quiz-result')).toBe(
    'These 6 values match your quiz answers most. Change any you like, then continue.',
  );
  expect(app.text('.selection-count')).toBe('6 of 6 values selected');
  const selected = $$(app.root, '.value-card[aria-pressed="true"] .value-card__name').map((name) => name.textContent);
  expect(selected.sort()).toStrictEqual(suggested.map((id) => value(id).name).sort());
  expect(readJson(window.localStorage, SELECTION_STORAGE_KEY), 'saved like any selection').toStrictEqual(suggested);
  expect(suggested).not.toContain('joy');
  expect(selected, 'in place of what was chosen before').not.toContain('Joy');

  app.click('.quiz-button');
  expect(app.text('.quiz-result'), 'a new quiz starts without the note').toBe('');
  app.click('.quiz-leave');
  expect(app.view()).toStrictEqual([EXPLORE]);
  expect(app.text('.selection-count'), 'leaving a quiz changes nothing').toBe('6 of 6 values selected');
  app.continueToCheckIn();
  expect(app.view()).toStrictEqual([CHECK_IN]);
});

test('the selection bar counts toward six values and only continues with exactly six', () => {
  const app = mountApp();
  const continueButton = $<HTMLButtonElement>(app.root, CONTINUE_BUTTON);
  const bar = () => [app.text('.selection-count'), app.text('.selection-guidance'), continueButton.disabled];
  expect(continueButton.textContent).toBe('Continue');
  expect(continueButton.getAttribute('aria-describedby'), 'the button explains why it is disabled').toBe(
    'selection-guidance',
  );
  expect($(app.root, '.selection-bar__inner [role="status"]').contains($(app.root, '.selection-guidance'))).toBe(true);
  expect(app.text('.selection-bar .storage-note')).toBe('Saved on this device. You can change these later.');
  expect(bar()).toStrictEqual(['0 of 6 values selected', 'Add 6 values to continue.', true]);

  app.toggle('Love');
  expect(bar()).toStrictEqual(['1 of 6 values selected', 'Add 5 values to continue.', true]);
  app.toggle('Connection', 'Friendship', 'Intimacy');
  app.toggle('Affection');
  expect(bar()).toStrictEqual(['5 of 6 values selected', 'Add 1 value to continue.', true]);
  app.toggle('Belonging');
  expect(bar()).toStrictEqual(['6 of 6 values selected', 'Ready when you are.', false]);
  app.toggle('Loyalty');
  expect(bar()).toStrictEqual(['7 of 6 values selected', 'Remove 1 value to continue.', true]);
  app.toggle('Trust');
  expect(bar()).toStrictEqual(['8 of 6 values selected', 'Remove 2 values to continue.', true]);

  // Even if the button were wrongly enabled, only exactly six values can continue.
  continueButton.disabled = false;
  app.continueToCheckIn();
  expect(app.view()).toStrictEqual([EXPLORE]);

  app.toggle('Loyalty', 'Trust');
  app.continueToCheckIn();
  expect(app.view()).toStrictEqual([CHECK_IN]);
  expect($$(app.root, '.check-in-screen .compass-value').map((name) => name.textContent)).toStrictEqual([
    'Love',
    'Connection',
    'Friendship',
    'Intimacy',
    'Affection',
    'Belonging',
  ]);
});

test('search finds values by their actions, forgives typing mistakes, and lists the best matches first', () => {
  const app = mountApp();
  const matchLines = () =>
    $$(app.root, '.value-card-item:not([hidden]) .value-card__match:not([hidden])').map((line) => line.textContent);
  app.search('thoughtful gesture');
  expect(visibleCards(app).slice(0, 2)).toStrictEqual(['Love', 'Affection']);
  expect(matchLines()[0], 'the card says why it matched').toBe('Action: Plan a small thoughtful gesture');
  app.search('lovr');
  expect(app.text('.results-count')).toMatch(/^\d+ values close to “love”$/);
  expect(visibleCards(app)[0]).toBe('Love');
  app.search('');
  expect(visibleCards(app), 'library order again').toStrictEqual(values.map((value) => value.name));
  expect(matchLines()).toStrictEqual([]);
  expect(app.text('.results-count')).toBe('120 values to explore');
});

test('search and category filters work together and update the counts', () => {
  const app = mountApp();
  const chip = (name: string) => findByText(app.root, '.category-chip', name);
  const visibleCategories = () => $$(app.root, '.value-category').filter((section) => !section.hidden).length;
  expect(app.text('.results-count')).toBe('120 values to explore');
  expect(app.text('#category-0 .category-count')).toBe('10 values');
  app.search('closeness');
  expect(app.text('.results-count')).toBe('6 values to explore');
  expect(app.text('#category-0 .category-count')).toBe('4 values');
  expect(visibleCards(app), 'best first: the description, then connections').toStrictEqual([
    'Intimacy',
    'Connection',
    'Affection',
    'Mutuality',
    'Authenticity',
    'Joy',
  ]);
  expect(
    $$(app.root, '.value-card-item:not([hidden]) .icon-button')
      .slice(0, 3)
      .map((button) => [button.getAttribute('aria-label'), button.title]),
    'each card is hidden with its buttons, named on hover too',
  ).toStrictEqual([
    ['See everything about Intimacy', 'See everything about Intimacy'],
    ['Compare Intimacy with another value', 'Compare Intimacy with another value'],
    ['Explore how Intimacy connects with other values', 'Explore how Intimacy connects with other values'],
  ]);
  app.click('.clear-filters');

  chip('Love & Relationships').click();
  expect(chip('Love & Relationships').getAttribute('aria-pressed')).toBe('true');
  expect(chip('All').getAttribute('aria-pressed')).toBe('false');
  expect(app.text('.results-count')).toBe('10 values to explore');
  expect(visibleCategories()).toBe(1);
  app.search('no such value');
  expect($(app.root, '.empty-state').hidden).toBe(false);
  app.click('.clear-filters');
  expect(chip('All').getAttribute('aria-pressed')).toBe('true');
  expect(visibleCategories()).toBe(12);
});

test('without storage, the app, check-ins, and notes still work for this visit and say so', () => {
  vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
    throw new DOMException('Access denied', 'SecurityError');
  });
  const app = mountApp();
  expect(app.text('.selection-bar .storage-note')).toBe(
    'Storage unavailable. Your choices will last for this visit only.',
  );
  app.chooseCoreValues(...SIX_VALUES);
  rate(app.root, 'Love', 3);
  app.saveCheckIn();
  expect(checkInStatus(app)).toBe('Storage unavailable. Your check-ins will last for this visit only.');
  app.myValues();
  app.write('Love', { definition: 'Care' });
  app.save();
  expect(notesStatus(app)).toBe('Storage unavailable. Your notes will last for this visit only.');
  app.explore();
  app.continueToCheckIn();
  tabNamed(app.root, 'General').click();
  expect(ratingOf(app.root, 'Love')).toBe(3);
  app.myValues();
  expect(averageOf(app.root, 'Love')).toBe('3.0');
  app.open('Love');
  expect(app.field('definition').value).toBe('Care');
});

test('the selection bar height is reserved when it resizes, only while the bar is shown', () => {
  const app = mountApp();
  const reserved = () => app.root.style.getPropertyValue('--selection-bar-height');
  layout.resize(640);
  expect(reserved()).toBe(`${layout.height}px`);
  app.chooseCoreValues(...SIX_VALUES);
  app.root.style.removeProperty('--selection-bar-height');
  layout.resize(600);
  expect(reserved(), 'the bar is hidden on the check-in').toBe('');
});
