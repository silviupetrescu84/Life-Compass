// @vitest-environment happy-dom
import { expect, test, vi } from 'vitest';
import { createFriendsScreen, type FriendsApi } from '../../src/features/friends/FriendsScreen';
import type { Friend, FriendsChange, FriendsOverview, Person } from '../../src/shared/friends';
import { $, $$, findByText, text, type } from '../support/dom';
import { NO_AVERAGES } from '../support/fixtures';

const ana: Person = { accountId: 2, name: 'Ana', email: 'ana@example.test' };
const ben: Friend = {
  accountId: 3,
  name: 'Ben',
  email: 'ben@example.test',
  valueIds: ['trust', 'courage', 'joy'],
  averages: NO_AVERAGES,
  notes: {},
};
const quiet: Friend = {
  accountId: 4,
  name: '',
  email: 'quiet@example.test',
  valueIds: [],
  averages: NO_AVERAGES,
  notes: {},
};
const EMPTY: FriendsOverview = { friends: [], incoming: [], outgoing: [] };
const answer = (overview: Partial<FriendsOverview>, outcome?: FriendsChange['outcome']): Promise<FriendsChange> =>
  Promise.resolve({ outcome, overview: { ...EMPTY, ...overview } });

const OFFLINE = 'Could not connect to Life Compass. Try again.';

/**
 * The friends screen over a fake API, whose calls each answer with `overview` unless a test says otherwise;
 * with `failFirstLoad`, loading fails once, as when offline.
 */
function mountFriends(overview: Partial<FriendsOverview> = {}, failFirstLoad = false) {
  const api = {
    friends: vi.fn(() => answer(overview)),
    requestFriend: vi.fn(() => answer(overview, 'requested')),
    accept: vi.fn(() => answer(overview)),
    decline: vi.fn(() => answer(overview)),
    cancel: vi.fn(() => answer(overview)),
    remove: vi.fn(() => answer(overview)),
  } satisfies FriendsApi;
  if (failFirstLoad) api.friends.mockRejectedValueOnce(new Error(OFFLINE));
  const onBack = vi.fn();
  const onOverview = vi.fn();
  const onCompare = vi.fn();
  const screen = createFriendsScreen({ api, onOverview, onCompare, onBack });
  document.body.replaceChildren(screen);
  return {
    api,
    onBack,
    onOverview,
    onCompare,
    screen,
    status: () => text(screen, '.friends-status'),
    error: () => text(screen, '.friends-error p'),
    names: (list: string) => $$(screen, `.${list} .person__name`).map((name) => name.textContent),
    settled: () => vi.waitFor(() => expect(screen.inert).toBe(false)),
  };
}

test('friends, requests for you, and requests waiting for an answer are listed once loaded', async () => {
  const { screen, status, names, settled, api } = mountFriends({
    friends: [ben, quiet],
    incoming: [ana],
    outgoing: ['cai@example.test'],
  });
  expect([status(), screen.inert], 'loading, with nothing to press meanwhile').toEqual(['Loading your friends…', true]);
  await settled();
  expect(api.friends).toHaveBeenCalledTimes(1);
  expect(status()).toBe('');
  expect(names('friends-incoming')).toEqual(['Ana']);
  expect(names('friends-list'), 'someone without a name is shown by email').toEqual(['Ben', 'quiet@example.test']);
  expect($$(screen, '.friends-list .person__email').map((email) => email.hidden)).toEqual([false, true]);
  expect(names('friends-outgoing')).toEqual(['cai@example.test']);
  expect($(screen, '.friends-empty').hidden).toBe(true);
});

test('with no friends or requests, only the empty list shows', async () => {
  const { screen, settled } = mountFriends();
  await settled();
  expect($(screen, '.friends-empty').hidden).toBe(false);
  expect($$(screen, '.friends-section').map((section) => section.hidden)).toEqual([true, false, true]);
});

test('sending a request says who will see it; a friend who had asked too becomes one at once', async () => {
  const { screen, api, status, settled } = mountFriends();
  await settled();
  const email = $<HTMLInputElement>(screen, '#friend-email');
  type(email, ' Cai@Example.test ');
  $(screen, '.friend-form').dispatchEvent(new Event('submit', { cancelable: true }));
  await settled();
  expect(api.requestFriend).toHaveBeenCalledWith('Cai@Example.test');
  expect(status()).toBe('Request sent to Cai@Example.test. They will see it when they sign in with that email.');
  expect(email.value, 'ready for another').toBe('');

  api.requestFriend.mockImplementationOnce(() => answer({ friends: [ben] }, 'friends'));
  type(email, 'BEN@example.test');
  $(screen, '.friend-form').dispatchEvent(new Event('submit', { cancelable: true }));
  await settled();
  expect(status()).toBe('Ben had asked too, so you are now friends.');
});

test('requests are accepted, declined, or cancelled, each saying what happened', async () => {
  const { screen, api, status, settled, onOverview } = mountFriends({
    incoming: [ana],
    outgoing: ['cai@example.test'],
  });
  await settled();
  expect(onOverview, 'friends are reported once loaded').toHaveBeenLastCalledWith({
    ...EMPTY,
    incoming: [ana],
    outgoing: ['cai@example.test'],
  });
  findByText(screen, 'button', 'Accept').click();
  await settled();
  expect(api.accept).toHaveBeenCalledWith(ana.accountId);
  expect(onOverview, 'and after each change').toHaveBeenCalledTimes(2);
  expect(status()).toBe('You and Ana are now friends.');
  $(screen, '[aria-label="Decline Ana"]').click();
  await settled();
  expect(api.decline).toHaveBeenCalledWith(ana.accountId);
  expect(status()).toBe('You declined Ana’s request.');
  $(screen, '[aria-label="Cancel the request to cai@example.test"]').click();
  await settled();
  expect(api.cancel).toHaveBeenCalledWith('cai@example.test');
  expect(status()).toBe('Your request to cai@example.test is cancelled.');
});

test('Compare values leads to the comparison with that friend', async () => {
  const { screen, settled, onCompare } = mountFriends({ friends: [ben, quiet] });
  await settled();
  $(screen, '[aria-label="Compare values with quiet@example.test"]').click();
  expect(onCompare).toHaveBeenCalledWith(quiet);
});

test('removing a friend asks first', async () => {
  const { screen, api, settled } = mountFriends({ friends: [ben, quiet] });
  await settled();
  const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValue(true);
  vi.stubGlobal('confirm', confirm);
  $(screen, '[aria-label="Remove quiet@example.test"]').click();
  expect(api.remove, 'not without confirming').not.toHaveBeenCalled();
  $(screen, '[aria-label="Remove quiet@example.test"]').click();
  await settled();
  expect(api.remove).toHaveBeenCalledWith(quiet.accountId);
  expect(confirm).toHaveBeenLastCalledWith(
    'Remove quiet@example.test from your friends? You will no longer see each other’s values.',
  );
  expect(text(screen, '.friends-status')).toBe('You and quiet@example.test are no longer friends.');
});

test('a failed load offers to try again; a failed change says why', async () => {
  const { screen, api, error, status, settled } = mountFriends({ friends: [ben] }, true);
  await settled();
  expect([error(), status()]).toEqual([OFFLINE, '']);
  expect($(screen, '.friends-lists').hidden, 'no lists until loaded').toBe(true);
  const retry = $<HTMLButtonElement>(screen, '.friends-error button');
  expect(retry.hidden).toBe(false);
  retry.click();
  await settled();
  expect([error(), retry.hidden, $(screen, '.friends-lists').hidden]).toEqual(['', true, false]);

  api.requestFriend.mockRejectedValueOnce(new Error('You are already friends.'));
  type($<HTMLInputElement>(screen, '#friend-email'), ben.email);
  $(screen, '.friend-form').dispatchEvent(new Event('submit', { cancelable: true }));
  await settled();
  expect([error(), status()]).toEqual(['You are already friends.', '']);
  expect($<HTMLButtonElement>(screen, '.friends-error button').hidden, 'nothing to retry').toBe(true);
});

test('Back returns to the values', () => {
  const { screen, onBack } = mountFriends();
  $(screen, '.friends-back').click();
  expect(onBack).toHaveBeenCalledTimes(1);
});
