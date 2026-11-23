// @vitest-environment happy-dom
import { expect, test, vi } from 'vitest';
import { CORE_STORAGE_KEY, SELECTION_STORAGE_KEY, type AccountSession } from '../../src/shared/compass-data';
import { CONTINUE_BUTTON, SIX_VALUES, toggleValues } from '../support/app';
import { useFixedToday } from '../support/clock';
import { $ } from '../support/dom';
import { useFakeLayout } from '../support/fake-layout';
import { SIX_VALUE_IDS } from '../support/fixtures';
import { button, heading, headerButton, json, navButton, noContent, startApp } from '../support/main-app';

const layout = useFakeLayout();
useFixedToday();
const EXPLORE = 'What matters most to you?';
const CHECK_IN = 'How did you live your values?';
const MY_VALUES = 'My values';

const nav = () => $(document, '.site-nav');
/** The navigation's button marked as the page on display, if any. */
const current = () => document.querySelector('.site-nav [aria-current="page"]')?.textContent ?? null;

test('once values are chosen, the header leads to My values and the daily check-in, marking the one shown', async () => {
  vi.stubGlobal('fetch', vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(json(null)));
  await startApp();
  await vi.waitFor(() => expect(heading()).toBe(EXPLORE));
  expect(nav().hidden, 'nothing to lead to before values are chosen').toBe(true);
  expect(nav().getAttribute('aria-label')).toBe('Your compass');

  toggleValues($(document, 'main'), ...SIX_VALUES);
  button(CONTINUE_BUTTON).click();
  expect([nav().hidden, heading(), current()]).toEqual([false, CHECK_IN, 'Daily check-in']);
  expect(document.querySelector('.my-values-button'), 'no longer at the bottom of the check-in').toBe(null);
  navButton('My values').click();
  expect([heading(), current()]).toEqual([MY_VALUES, 'My values']);
  expect(document.activeElement, 'focus moves to the new view').toBe($(document, '.compass-screen h1'));
  navButton('Daily check-in').click();
  expect([heading(), current()]).toEqual([CHECK_IN, 'Daily check-in']);

  headerButton('Sign in').click();
  expect(nav().hidden, 'not while signing in, which has its own way back').toBe(true);
  button('.account-back').click();
  expect([nav().hidden, current()]).toEqual([false, 'Daily check-in']);

  navButton('My values').click();
  button('.restart-button').click();
  button('.confirm-restart').click();
  expect([heading(), nav().hidden]).toEqual([EXPLORE, true]);
});

test('the header stays at the top, and its height is kept for scrolling to things below it', async () => {
  vi.stubGlobal('fetch', vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(json(null)));
  await startApp();
  await vi.waitFor(() => expect(heading()).toBe(EXPLORE));
  layout.resize(800);
  expect(document.documentElement.style.getPropertyValue('--header-height')).toBe(`${layout.height}px`);
});

test('signed in, the navigation leads back from the profile and friends, and save news shows in the header', async () => {
  const session: AccountSession = {
    accountId: 1,
    email: 'sam@example.test',
    name: 'Sam',
    friendRequests: 0,
    data: { [SELECTION_STORAGE_KEY]: JSON.stringify(SIX_VALUE_IDS), [CORE_STORAGE_KEY]: JSON.stringify(SIX_VALUE_IDS) },
  };
  vi.stubGlobal(
    'fetch',
    vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(json(session))
      .mockResolvedValueOnce(json({ overview: { friends: [], incoming: [], outgoing: [] } }))
      .mockResolvedValueOnce(noContent()),
  );
  await startApp();
  await vi.waitFor(() => expect(heading()).toBe(CHECK_IN));
  expect($(document, '.site-header').contains($(document, '.account-feedback'))).toBe(true);
  expect(current()).toBe('Daily check-in');

  headerButton('Friends').click();
  expect([heading(), current()], 'no view of the compass is shown').toEqual(['Friends', null]);
  navButton('My values').click();
  expect([heading(), current()]).toEqual([MY_VALUES, 'My values']);
  headerButton('Sam').click();
  navButton('Daily check-in').click();
  expect(heading()).toBe(CHECK_IN);

  button('.logout-button').click();
  await vi.waitFor(() => expect(heading()).toBe(EXPLORE));
  expect(document.querySelector('.account-feedback'), 'gone with the account').toBe(null);
  expect(nav().hidden).toBe(true);
});
