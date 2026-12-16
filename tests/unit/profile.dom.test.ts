// @vitest-environment happy-dom
import { expect, test, vi } from 'vitest';
import { createProfileScreen } from '../../src/app/ProfileScreen';
import { CORE_STORAGE_KEY, SELECTION_STORAGE_KEY, type AccountSession } from '../../src/shared/compass-data';
import type { Friend, FriendsOverview } from '../../src/shared/friends';
import { NAME_MAX_LENGTH, NAME_REQUIREMENTS } from '../../src/shared/profile';
import { useFixedToday } from '../support/clock';
import { $, text, type } from '../support/dom';
import { useFakeLayout } from '../support/fake-layout';
import { NO_AVERAGES, SIX_VALUE_IDS } from '../support/fixtures';
import {
  button,
  heading,
  headerButton,
  headerLabels,
  json,
  noContent,
  requestBody,
  startApp,
  submitAccountForm,
} from '../support/main-app';

useFakeLayout();
useFixedToday();
const CHECK_IN = 'How did you live your values?';
const EXPLORE = 'What matters most to you?';
const NO_FRIENDS: FriendsOverview = { friends: [], incoming: [], outgoing: [] };
const BEN: Friend = {
  accountId: 2,
  name: 'Ben',
  email: 'ben@example.test',
  valueIds: ['trust', 'courage', 'joy'],
  averages: { ...NO_AVERAGES, general: { trust: 4 } },
  notes: {},
};
const session: AccountSession = {
  accountId: 1,
  email: 'sam@example.test',
  name: 'Sam Rivers',
  friendRequests: 0,
  data: { [SELECTION_STORAGE_KEY]: JSON.stringify(SIX_VALUE_IDS), [CORE_STORAGE_KEY]: JSON.stringify(SIX_VALUE_IDS) },
};

/** The profile screen on its own, with a save that resolves unless told otherwise. */
function mountProfile(name = 'Sam Rivers', saveName = vi.fn(() => Promise.resolve())) {
  const onSaved = vi.fn();
  const onBack = vi.fn();
  const screen = createProfileScreen({ email: 'sam@example.test', name, saveName, onSaved, onBack });
  document.body.replaceChildren(screen);
  const input = $<HTMLInputElement>(screen, '#profile-name');
  const submit = () => $(screen, '.profile-form').dispatchEvent(new Event('submit', { cancelable: true }));
  const settled = () =>
    vi.waitFor(() => expect($<HTMLButtonElement>(screen, '.profile-form button').disabled).toBe(false));
  return { screen, input, submit, settled, saveName, onSaved, onBack, status: () => text(screen, '.profile-status') };
}

test('the profile shows the name, which can be changed, and the email', async () => {
  const { screen, input, submit, settled, saveName, onSaved, status } = mountProfile();
  expect([input.value, input.maxLength, input.autocomplete]).toEqual(['Sam Rivers', NAME_MAX_LENGTH, 'name']);
  expect(text(screen, '.profile-email')).toBe('Email: sam@example.test');
  expect(status()).toBe('');
  type(input, '  Sam   R. ');
  submit();
  submit();
  await settled();
  expect(saveName, 'a second press waits for the first').toHaveBeenCalledOnce();
  expect(saveName).toHaveBeenCalledWith('Sam R.');
  expect([input.value, status()]).toEqual(['Sam R.', 'Your name is saved.']);
  expect(onSaved).toHaveBeenCalledWith('Sam R.');
});

test('a missing name is asked for; an empty one is refused, and a failed save says why', async () => {
  const saveName = vi.fn(() => Promise.reject(new Error('Your session ended. Reload to sign in again.')));
  const { screen, input, submit, settled, onSaved, status, onBack } = mountProfile('', saveName);
  expect(status()).toBe('Add your name, so friends know who you are.');
  submit();
  expect([text(screen, '.account-error'), status()]).toEqual([NAME_REQUIREMENTS, '']);
  expect(document.activeElement).toBe(input);
  expect(saveName).not.toHaveBeenCalled();
  type(input, 'Sam');
  submit();
  await settled();
  expect(text(screen, '.account-error')).toBe('Your session ended. Reload to sign in again.');
  expect(onSaved).not.toHaveBeenCalled();
  $(screen, '.account-back').click();
  expect(onBack).toHaveBeenCalledOnce();
});

test('creating an account asks for a name; signing in does not', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(json(null));
  vi.stubGlobal('fetch', fetch);
  await startApp();
  await vi.waitFor(() => expect(heading()).toBe('What matters most to you?'));
  headerButton('Create account').click();
  const field = $(document, '.account-name-field');
  expect([field.hidden, $<HTMLInputElement>(document, '#account-name').required]).toEqual([false, true]);
  submitAccountForm('sam@example.test', 'Long password!', '   ');
  expect(text(document, '.account-error')).toBe(NAME_REQUIREMENTS);
  expect(document.activeElement?.id).toBe('account-name');
  expect(fetch, 'nothing sent').toHaveBeenCalledOnce();

  button('.account-switch').click();
  expect([field.hidden, $<HTMLInputElement>(document, '#account-name').required]).toEqual([true, false]);
  fetch.mockResolvedValueOnce(json(session));
  submitAccountForm('sam@example.test', 'Long password!', '');
  await vi.waitFor(() => expect(heading()).toBe(CHECK_IN));
  expect(requestBody(fetch, 1), 'no name to sign in').toEqual({
    email: 'sam@example.test',
    password: 'Long password!',
  });
});

test('signed in, the header names the person and leads to their profile and friends, and back', async () => {
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(json(session))
    .mockResolvedValueOnce(noContent())
    .mockResolvedValueOnce(json({ overview: { ...NO_FRIENDS, friends: [BEN] } }))
    .mockResolvedValueOnce(json({ overview: NO_FRIENDS }));
  vi.stubGlobal('fetch', fetch);
  await startApp();
  await vi.waitFor(() => expect(heading()).toBe(CHECK_IN));
  expect(headerLabels()).toEqual(['Sam Rivers', 'Friends', 'Log out']);
  const profile = headerButton('Sam Rivers');
  expect(profile.getAttribute('aria-label')).toBe('Your profile: Sam Rivers');

  profile.click();
  expect(heading()).toBe('Your profile');
  expect(document.activeElement, 'focus moves to the new screen').toBe($(document, '#profile-title'));
  expect(document.querySelector('.account-feedback'), 'save news still shows').not.toBe(null);
  type($<HTMLInputElement>(document, '#profile-name'), 'Sam R.');
  $(document, '.profile-form').dispatchEvent(new Event('submit', { cancelable: true }));
  await vi.waitFor(() => expect(headerLabels()[0]).toBe('Sam R.'));
  expect(fetch.mock.calls[1]?.[0]).toBe('/api/profile');
  expect(fetch.mock.calls[1]?.[1]).toMatchObject({
    method: 'PUT',
    headers: { 'X-Life-Compass-Account': '1' },
  });
  expect(requestBody(fetch, 1)).toEqual({ name: 'Sam R.' });
  expect(headerButton('Sam R.').getAttribute('aria-label')).toBe('Your profile: Sam R.');
  button('.account-back').click();
  expect(heading(), 'back to the values as they were').toBe(CHECK_IN);

  headerButton('Friends').click();
  expect(heading()).toBe('Friends');
  await vi.waitFor(() => expect($(document, '.friends-lists').hidden).toBe(false));
  expect(fetch.mock.calls[2]?.[0]).toBe('/api/friends');
  button('.friend .secondary-button').click();
  expect(heading()).toBe('You and Ben');
  expect(text(document, '.friend-compare__shared'), 'compared with the values on this compass').toBe(
    'Values in common: Trust and Courage.',
  );
  button('.friend-compare-back').click();
  expect(heading(), 'back to the friends as they were').toBe('Friends');
  expect(fetch, 'without loading them again').toHaveBeenCalledTimes(3);
  button('.friend .secondary-button').click();
  headerButton('Sam R.').click();
  expect(heading(), 'the header leads away from the comparison too').toBe('Your profile');
  button('.account-back').click();
  headerButton('Friends').click();
  button('.friends-back').click();
  expect(heading()).toBe(CHECK_IN);
});

test('without a name, the header shows the email; logging out works from any screen', async () => {
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(json({ ...session, name: '', data: {} }))
    .mockResolvedValueOnce(json({ overview: { ...NO_FRIENDS, friends: [BEN] } }))
    .mockResolvedValueOnce(noContent());
  vi.stubGlobal('fetch', fetch);
  await startApp();
  await vi.waitFor(() => expect(heading()).toBe(EXPLORE));
  expect(headerLabels()).toEqual(['sam@example.test', 'Friends', 'Log out']);
  headerButton('Friends').click();
  await vi.waitFor(() => expect($(document, '.friends-lists').hidden).toBe(false));
  button('.friend .secondary-button').click();
  expect(text(document, '.friend-compare__empty'), 'no values chosen yet').toBe('You have not chosen your values yet.');
  button('.logout-button').click();
  expect($(document, 'main').inert, 'the friends screen waits meanwhile').toBe(true);
  await vi.waitFor(() => expect(heading()).toBe(EXPLORE));
  expect(headerLabels()).toEqual(['Sign in', 'Create account']);
});

test('the Friends button counts the requests waiting, and the count follows them as they are answered', async () => {
  const ANA = { accountId: 3, name: 'Ana', email: 'ana@example.test' };
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(json({ ...session, friendRequests: 2 }))
    .mockResolvedValueOnce(json({ overview: { ...NO_FRIENDS, incoming: [ANA] } }))
    .mockResolvedValueOnce(
      json({ overview: { ...NO_FRIENDS, friends: [{ ...ANA, valueIds: [], averages: NO_AVERAGES, notes: {} }] } }),
    );
  vi.stubGlobal('fetch', fetch);
  await startApp();
  await vi.waitFor(() => expect(heading()).toBe(CHECK_IN));
  const friends = button('.friends-button');
  const shown = () => [text(friends, '.notification-badge'), friends.getAttribute('aria-label')];
  expect(shown()).toEqual(['2', 'Friends, 2 requests waiting']);

  friends.click();
  await vi.waitFor(() => expect(shown()).toEqual(['1', 'Friends, 1 request waiting']));
  button('.friend-request .primary-button').click();
  await vi.waitFor(() => expect(friends.querySelector('.notification-badge')).toBe(null));
  expect([friends.textContent, friends.getAttribute('aria-label')]).toEqual(['Friends', null]);
});
