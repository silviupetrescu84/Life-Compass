// @vitest-environment happy-dom
import { expect, test, vi } from 'vitest';
import {
  CHECK_INS_STORAGE_KEY,
  COMPASS_STORAGE_KEYS,
  DONE_ACTIONS_STORAGE_KEY,
  CORE_STORAGE_KEY,
  NOTES_STORAGE_KEY,
  SELECTION_STORAGE_KEY,
  type AccountSession,
} from '../../src/shared/compass-data';
import { EMAIL_MAX_LENGTH, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '../../src/shared/credentials';
import { checkInSaveButton, CONTINUE_BUTTON, noteField, rate, SIX_VALUES, toggleValues } from '../support/app';
import { TODAY, useFixedToday } from '../support/clock';
import { mountCheckIn, mountMyValues } from '../support/compass';
import { $, findByText, text, type } from '../support/dom';
import { useFakeLayout } from '../support/fake-layout';
import { everyEntryCleared, INVALID_SIGNUP_PASSWORDS, note, SIX_VALUE_IDS, sixValuesAt } from '../support/fixtures';
import {
  badSave,
  button,
  expectSkipLinkToMain,
  heading,
  headerButton,
  headerLabels,
  json,
  navButton,
  noContent,
  requestBody,
  startApp,
  submitAccountForm,
} from '../support/main-app';

useFakeLayout();
useFixedToday();

const EXPLORE = 'What matters most to you?';
const CHECK_IN = 'How did you live your values?';
const MY_VALUES = 'My values';
const credentials = { email: 'person@example.test', password: 'Long password!' };
const emptyAccount: AccountSession = {
  accountId: 1,
  email: credentials.email,
  name: 'Sam Rivers',
  friendRequests: 0,
  data: {},
};
const SIGNED_IN_HEADER = ['Sam Rivers', 'Friends', 'Log out'];
const accountWithCompass: AccountSession = {
  ...emptyAccount,
  data: {
    [SELECTION_STORAGE_KEY]: JSON.stringify(SIX_VALUE_IDS),
    [CORE_STORAGE_KEY]: JSON.stringify(SIX_VALUE_IDS),
  },
};
const MOVED = 'Your compass is now saved to your account.';
const KEPT_ON_DEVICE =
  'Your account already has a compass, so it is shown here. The one you made before signing in stays on this device.';

/** Starts the app for a visitor who is not signed in; later responses come from `responses`. */
async function startAsVisitor(...responses: Response[]) {
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(json(null));
  for (const response of responses) fetch.mockResolvedValueOnce(response);
  vi.stubGlobal('fetch', fetch);
  await startApp();
  await vi.waitFor(() => expect(heading()).toBe(EXPLORE));
  return { fetch, main: $(document, 'main') };
}

/** Chooses the six values and continues to today's check-in. */
function buildCompass(main: HTMLElement): void {
  toggleValues(main, ...SIX_VALUES);
  button(CONTINUE_BUTTON).click();
  expect(heading()).toBe(CHECK_IN);
}

/** Goes to My values, opens a value, and types a definition, without saving it. */
function writeDefinition(main: HTMLElement, valueName: string, definition: string): void {
  navButton('My values').click();
  findByText(main, 'button.compass-value', valueName).click();
  type(noteField(main, 'definition'), definition);
}

const deviceCompass = () => COMPASS_STORAGE_KEYS.map((key) => localStorage.getItem(key));

test('checks the session first, then lets visitors start choosing values without an account', async () => {
  vi.resetModules();
  await expect(import('../../src/app/main')).rejects.toThrow('Application root is missing.');
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockRejectedValueOnce(new Error('Offline'))
    .mockResolvedValueOnce(json(null));
  vi.stubGlobal('fetch', fetch);
  await startApp();
  expect(text(document, '.site-header .brand').trim()).toBe('Life Compass');
  expect(document.querySelector('.values-results'), 'nothing is shown before the session is known').toBeNull();
  expect(headerLabels()).toEqual([]);
  expectSkipLinkToMain();
  await vi.waitFor(() => expect(text(document, 'main [role="status"]')).toContain('Could not connect'));
  button('main button').click();

  await vi.waitFor(() => expect(heading()).toBe(EXPLORE));
  expect(headerLabels(), 'top right, at any point').toEqual(['Sign in', 'Create account']);
  expect(text(document, '.selection-bar .storage-note')).toBe('Saved on this device. You can change these later.');
  expectSkipLinkToMain();
});

test('Sign in and Create account at the top right open the account screen, and Back returns with nothing lost', async () => {
  const { main } = await startAsVisitor();
  toggleValues(main, 'Love', 'Trust');

  headerButton('Create account').click();
  expect(heading()).toBe('Create account');
  expect(document.activeElement).toBe($(document, '#account-title'));
  expect(headerLabels(), 'the account screen offers its own choices').toEqual([]);
  expect(text(document, '.account-introduction')).toContain('moves into your new account');
  expectSkipLinkToMain();
  button('.account-back').click();
  expect($(document, 'main'), 'the same screen, not a new one').toBe(main);
  expect(heading()).toBe(EXPLORE);
  expect(document.activeElement).toBe($(document, '#page-title'));
  expect(text(document, '.selection-count')).toBe('2 of 6 values selected');
  expect(headerLabels()).toEqual(['Sign in', 'Create account']);

  headerButton('Sign in').click();
  expect(heading()).toBe('Sign in');
  expect(text(document, '.account-introduction')).toContain('If your account has none yet');
  const email = $<HTMLInputElement>(document, '#account-email');
  const password = $<HTMLInputElement>(document, '#account-password');
  expect([email.type, password.type]).toEqual(['email', 'password']);
  expect([email.maxLength, password.maxLength]).toEqual([EMAIL_MAX_LENGTH, PASSWORD_MAX_LENGTH]);
  expect(password.minLength, 'sign-in leaves password length to the server').toBe(1);
  button('.account-switch').click();
  expect(heading()).toBe('Create account');
  expect(password.minLength).toBe(PASSWORD_MIN_LENGTH);
  button('.account-switch').click();
  expect(heading()).toBe('Sign in');
});

test('the check-in and My values invite visitors to create an account; unsaved notes survive a look at the form', async () => {
  const { main } = await startAsVisitor();
  for (const invitation of main.querySelectorAll('.compass-account')) {
    expect(invitation.closest('[hidden]'), 'not while choosing values').not.toBeNull();
  }
  buildCompass(main);
  expect(text(main, '.check-in-screen .compass-account h2')).toBe('Keep your compass');
  writeDefinition(main, 'Love', 'Care in action');

  button('.compass-screen .compass-account button').click();
  expect(heading()).toBe('Create account');
  button('.account-back').click();
  expect(heading()).toBe(MY_VALUES);
  expect(noteField(main, 'definition').value).toBe('Care in action');
  expect(text(main, '.notes-save [role="status"]')).toBe('Unsaved changes to Love.');
});

test('the check-in and My values show the invitation only when offered one', () => {
  for (const mount of [mountCheckIn, mountMyValues]) {
    document.body.replaceChildren();
    expect(mount(['love']).root.querySelector('.compass-account')).toBeNull();
    const onCreateAccount = vi.fn();
    const { root } = mount(['love'], undefined, { onCreateAccount });
    $(root, '.compass-account button').click();
    expect(onCreateAccount).toHaveBeenCalledOnce();
  }
});

test('creating an account moves everything on this device into it, unsaved edits too, then clears the device', async () => {
  const { fetch, main } = await startAsVisitor(json(emptyAccount, 201), noContent(), noContent());
  buildCompass(main);
  checkInSaveButton(main).click();
  $(main, '.calendar__day[data-day="2026-11-20"]').click();
  rate(main, 'Love', 2);
  writeDefinition(main, 'Love', 'Care in action');
  button('.done-toggle').click();
  const didToday = text(main, '.done-today li > span');
  button('.compass-screen .compass-account button').click();
  // On a phone, the form is taller than the screen, so people scroll down to reach the button.
  window.scrollTo(0, 400);
  submitAccountForm(credentials.email, credentials.password);
  expect(button('.account-back').disabled, 'nothing else can be pressed while signing up').toBe(true);

  await vi.waitFor(() => expect(text(document, '.account-feedback p')).toBe(MOVED));
  expect($(document, '.account-feedback').classList.contains('is-error'), 'good news is not an error').toBe(false);
  expect(heading(), "straight back to today's check-in").toBe(CHECK_IN);
  expect(window.scrollY, 'from the top, as a new page would be').toBe(0);
  expect(headerLabels()).toEqual(SIGNED_IN_HEADER);
  expect(document.querySelector('.compass-account'), 'nothing left to invite to').toBeNull();
  expect(requestBody(fetch, 1), 'signing up sends the credentials and name').toEqual({
    ...credentials,
    name: 'Sam Rivers',
  });
  expect(fetch.mock.calls[2]?.[0]).toBe('/api/compass');
  expect(requestBody(fetch, 2)).toEqual({
    [SELECTION_STORAGE_KEY]: JSON.stringify(SIX_VALUE_IDS),
    [CORE_STORAGE_KEY]: JSON.stringify(SIX_VALUE_IDS),
    ...everyEntryCleared({
      [NOTES_STORAGE_KEY]: { love: note({ definition: 'Care in action' }) },
      [CHECK_INS_STORAGE_KEY]: {
        [TODAY]: { general: sixValuesAt(5) },
        '2026-11-20': { general: { ...sixValuesAt(5), love: 2 } },
      },
      [DONE_ACTIONS_STORAGE_KEY]: { [TODAY]: { love: [didToday] } },
    }),
  });
  expect(
    deviceCompass().every((saved) => saved === null),
    'removed from the device once saved',
  ).toBe(true);
  const signedIn = $(document, 'main');
  navButton('My values').click();
  expect(text(signedIn, '.compass-rating-handle[aria-label^="Love:"]'), '(5 + 2) / 2').toBe('3.5');
  findByText(signedIn, 'button.compass-value', 'Love').click();
  expect(noteField(signedIn, 'definition').value).toBe('Care in action');

  button('.logout-button').click();
  await vi.waitFor(() => expect(heading()).toBe(EXPLORE));
  expect(text(document, '.selection-count'), 'logging out starts afresh').toBe('0 of 6 values selected');
  expect(headerLabels()).toEqual(['Sign in', 'Create account']);
});

test('if moving the compass fails, it stays on this device until a retry saves it', async () => {
  const { fetch, main } = await startAsVisitor(json(emptyAccount), badSave(), noContent());
  toggleValues(main, 'Love');
  headerButton('Sign in').click();
  submitAccountForm(credentials.email, credentials.password);

  await vi.waitFor(() => expect(text(document, '.account-feedback p')).toBe('Save failed. Try again.'));
  expect($(document, '.account-feedback').classList.contains('is-error')).toBe(true);
  expect(localStorage.getItem(SELECTION_STORAGE_KEY)).toBe('["love"]');
  button('.account-feedback button').click();
  await vi.waitFor(() => expect(text(document, '.account-feedback p')).toBe(MOVED));
  expect($(document, '.account-feedback').classList.contains('is-error')).toBe(false);
  expect(deviceCompass().every((saved) => saved === null)).toBe(true);
  expect(requestBody(fetch, 2)).toEqual({
    [SELECTION_STORAGE_KEY]: '["love"]',
    [CORE_STORAGE_KEY]: null,
    ...everyEntryCleared(),
  });
  expect(requestBody(fetch, 3), 'the retry sends the same compass').toEqual(requestBody(fetch, 2));
  expect(text(document, '.selection-count')).toBe('1 of 6 values selected');
});

test('signing in to an account that has a compass shows it, and leaves the one on this device alone', async () => {
  const { fetch, main } = await startAsVisitor(json(accountWithCompass), noContent());
  toggleValues(main, 'Love');
  headerButton('Sign in').click();
  submitAccountForm(credentials.email, credentials.password);

  await vi.waitFor(() => expect(heading()).toBe(CHECK_IN));
  expect(text(document, '.account-feedback p')).toBe(KEPT_ON_DEVICE);
  expect(fetch, 'nothing is uploaded').toHaveBeenCalledTimes(2);
  expect(localStorage.getItem(SELECTION_STORAGE_KEY)).toBe('["love"]');

  button('.logout-button').click();
  await vi.waitFor(() => expect(heading()).toBe(EXPLORE));
  expect(text(document, '.selection-count'), 'the device compass is still there').toBe('1 of 6 values selected');
});

test('a visitor who has chosen nothing yet signs up without any upload', async () => {
  const { fetch } = await startAsVisitor(json(emptyAccount, 201));
  headerButton('Create account').click();
  submitAccountForm(credentials.email, credentials.password);
  await vi.waitFor(() => expect(headerLabels()).toEqual(SIGNED_IN_HEADER));
  expect(heading()).toBe(EXPLORE);
  expect(document.activeElement).toBe($(document, '#page-title'));
  expect(text(document, '.account-feedback p')).toBe('');
  expect(fetch).toHaveBeenCalledTimes(2);
});

test('sign-in errors are shown on the form, and a second submit waits for the first', async () => {
  const { fetch } = await startAsVisitor(
    new Response('unavailable', { status: 503 }),
    json(accountWithCompass),
    noContent(),
  );
  headerButton('Sign in').click();
  submitAccountForm(credentials.email, 'long password');
  submitAccountForm(credentials.email, 'ignored while signing in');
  await vi.waitFor(() => expect(text(document, '.account-error')).toContain('could not complete'));
  expect(button('.account-back').disabled).toBe(false);
  submitAccountForm(credentials.email, 'long password');
  await vi.waitFor(() => expect(heading()).toBe(CHECK_IN));
  expectSkipLinkToMain();

  button('.logout-button').click();
  await vi.waitFor(() => expect(heading()).toBe(EXPLORE));
  expect(fetch.mock.calls.map(([path]) => path)).toEqual(['/api/session', '/api/login', '/api/login', '/api/logout']);
  expect(requestBody(fetch, 2)).toEqual({ email: credentials.email, password: 'long password' });
});

test('the eye button shows the password, hides it again, and the password is hidden whenever the form is sent', async () => {
  const { fetch } = await startAsVisitor(json({ error: 'Email or password is incorrect.' }, 401));
  headerButton('Sign in').click();
  const password = $<HTMLInputElement>(document, '#account-password');
  const eye = button('.password-toggle');
  const state = () => [password.type, eye.getAttribute('aria-label'), eye.title, eye.querySelectorAll('path').length];
  expect([eye.type, eye.getAttribute('aria-controls')]).toStrictEqual(['button', 'account-password']);
  expect($(document, '.password-field').contains(password), 'the button sits inside the field').toBe(true);
  expect(state()).toStrictEqual(['password', 'Show password', 'Show password', 1]);

  type(password, 'Long password!');
  eye.click();
  expect(state(), 'shown, with the crossed-out eye to hide it').toStrictEqual([
    'text',
    'Hide password',
    'Hide password',
    3,
  ]);
  expect(password.value).toBe('Long password!');
  expect(fetch, 'pressing it does not send the form').toHaveBeenCalledTimes(1);
  eye.click();
  expect(state()).toStrictEqual(['password', 'Show password', 'Show password', 1]);

  eye.click();
  submitAccountForm(credentials.email, 'Long password!');
  expect(password.type, 'sent hidden, so browsers still offer to save it').toBe('password');
  await vi.waitFor(() => expect(text(document, '.account-error')).toBe('Email or password is incorrect.'));
  eye.click();
  button('.account-switch').click();
  expect(state(), 'switching to Create account starts hidden').toStrictEqual([
    'password',
    'Show password',
    'Show password',
    1,
  ]);
});

test('shows password requirements and blocks invalid passwords before submitting signup', async () => {
  const { fetch } = await startAsVisitor();
  headerButton('Create account').click();
  const requirements = text(document, '#account-password-hint');
  expect(requirements).toContain('8–128 characters');
  expect(requirements).toContain('one uppercase letter and one special character');
  for (const password of INVALID_SIGNUP_PASSWORDS) {
    submitAccountForm(credentials.email, password);
    expect(text(document, '.account-error')).toBe(requirements);
  }
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(document.activeElement?.id).toBe('account-password');
});
