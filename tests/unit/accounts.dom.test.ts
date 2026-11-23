// @vitest-environment happy-dom
import { expect, test, vi } from 'vitest';
import { createAccountStorage } from '../../src/app/accounts';
import {
  CHECK_INS_STORAGE_KEY,
  CORE_STORAGE_KEY,
  NOTES_STORAGE_KEY,
  SELECTION_STORAGE_KEY,
  type AccountSession,
} from '../../src/shared/compass-data';
import {
  checkInSaveButton,
  CONTINUE_BUTTON,
  noteField,
  noteSaveButton,
  rate,
  ratingOf,
  SIX_VALUES,
  toggleValues,
} from '../support/app';
import { TODAY, useFixedToday } from '../support/clock';
import { $, findByText, text, type } from '../support/dom';
import { useFakeLayout } from '../support/fake-layout';
import { everyEntryCleared, note, SIX_VALUE_IDS, sixValuesAt } from '../support/fixtures';
import { badSave, button, heading, json, navButton, noContent, requestBody, startApp } from '../support/main-app';

useFakeLayout();
useFixedToday();
const CHECK_IN = 'How did you live your values?';

const session: AccountSession = {
  accountId: 1,
  email: 'person@example.test',
  name: 'Sam Rivers',
  friendRequests: 0,
  data: {
    [SELECTION_STORAGE_KEY]: JSON.stringify(SIX_VALUE_IDS),
    [CORE_STORAGE_KEY]: JSON.stringify(SIX_VALUE_IDS),
  },
};

test('saves account selections, check-ins, and notes, retries failed changes, and clears the account compass', async () => {
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(json({ ...session, data: {} }))
    .mockResolvedValueOnce(noContent())
    .mockResolvedValueOnce(badSave())
    .mockResolvedValueOnce(noContent())
    .mockResolvedValueOnce(noContent())
    .mockResolvedValueOnce(noContent());
  vi.stubGlobal('fetch', fetch);
  await startApp();
  await vi.waitFor(() => expect(heading()).toBe('What matters most to you?'));
  const checkInStatus = () => text(document, '.check-in-save [role="status"]');
  const main = $(document, 'main');
  const before = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(before);
  expect(before.defaultPrevented).toBe(false);
  toggleValues(main, ...SIX_VALUES);
  button(CONTINUE_BUTTON).click();
  const pending = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(pending);
  expect(pending.defaultPrevented).toBe(true);
  await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
  expect(requestBody(fetch, 1)).toEqual(session.data);

  expect(heading()).toBe(CHECK_IN);
  rate(main, 'Love', 4);
  expect(ratingOf(main, 'Love')).toBe(4);
  checkInSaveButton(main).click();
  expect(checkInStatus()).toBe('Saving…');
  await vi.waitFor(() => expect(text(document, '.account-feedback p')).toContain('Save failed'));
  expect(checkInStatus(), 'the failure is explained above, with Retry').toBe('Not saved to your account yet.');
  button('.account-feedback button').click();
  await vi.waitFor(() => expect(button('.account-feedback button').hidden).toBe(true));
  expect(fetch.mock.calls[2]![1]!.body).toBe(fetch.mock.calls[3]![1]!.body);
  expect(requestBody(fetch, 3)).toEqual({
    [CHECK_INS_STORAGE_KEY]: { entries: { [TODAY]: { general: { ...sixValuesAt(5), love: 4 } } } },
  });

  navButton('My values').click();
  findByText(main, 'button.compass-value', 'Love').click();
  type(noteField(main, 'definition'), 'Care in action');
  noteSaveButton(main).click();
  await vi.waitFor(() => expect(text(main, '.notes-save [role="status"]')).toBe('Saved to your account.'));
  expect(requestBody(fetch, 4)).toEqual({
    [NOTES_STORAGE_KEY]: { entries: { love: note({ definition: 'Care in action' }) } },
  });
  button('.restart-button').click();
  button('.confirm-restart').click();
  await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(6));
  expect(requestBody(fetch, 5)).toEqual({
    [SELECTION_STORAGE_KEY]: null,
    [CORE_STORAGE_KEY]: null,
    ...everyEntryCleared(),
  });
  button('.logout-button').click();
  await vi.waitFor(() => expect(heading()).toBe('What matters most to you?'));
});

test('lets the user stay or log out when a pending save fails', async () => {
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(json(session))
    .mockResolvedValueOnce(badSave())
    .mockResolvedValueOnce(badSave())
    .mockResolvedValueOnce(badSave())
    .mockResolvedValueOnce(json({ error: 'Could not log out.' }, 500))
    .mockResolvedValueOnce(badSave())
    .mockResolvedValueOnce(noContent());
  vi.stubGlobal('fetch', fetch);
  const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValue(true);
  vi.stubGlobal('confirm', confirm);
  await startApp();
  await vi.waitFor(() => expect(heading()).toBe(CHECK_IN));
  const main = $(document, 'main');
  rate(main, 'Love', 4);
  checkInSaveButton(main).click();
  await vi.waitFor(() => expect(checkInSaveButton(main).disabled).toBe(false));

  button('.logout-button').click();
  await vi.waitFor(() => expect(button('.logout-button').disabled).toBe(false));
  expect(confirm).toHaveBeenCalledOnce();
  expect(fetch).toHaveBeenCalledTimes(3);

  button('.logout-button').click();
  await vi.waitFor(() => expect(text(document, '.account-feedback p')).toBe('Could not log out.'));
  expect($(document, '.account-feedback').classList.contains('is-error')).toBe(true);
  button('.logout-button').click();
  await vi.waitFor(() => expect(heading()).toBe('What matters most to you?'));
});

test('merges failed batches with new edits and drains edits made while a save is in flight', async () => {
  function defer() {
    let complete!: (response: Response) => void;
    const promise = new Promise<Response>((resolve) => {
      complete = resolve;
    });
    return { promise, resolve: complete };
  }
  const first = defer();
  const second = defer();
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockReturnValueOnce(first.promise)
    .mockReturnValueOnce(second.promise)
    .mockResolvedValueOnce(noContent());
  vi.stubGlobal('fetch', fetch);
  const account = createAccountStorage(session, vi.fn());
  const { storage } = account;
  storage.setItem('unrelated', 'ignored');
  storage.removeItem('unrelated');
  expect(storage.getItem('unrelated')).toBeNull();
  storage.setItem(NOTES_STORAGE_KEY, '{"love":{"rating":5}}');
  const failed = account.save();
  await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
  storage.setItem(NOTES_STORAGE_KEY, '{"love":{"rating":5},"trust":{"rating":4}}');
  first.resolve(badSave());
  expect(await failed).toBe(false);

  const saved = account.save();
  await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
  expect(requestBody(fetch, 1)).toEqual({
    [NOTES_STORAGE_KEY]: { entries: { love: { rating: 5 }, trust: { rating: 4 } } },
  });
  storage.removeItem(NOTES_STORAGE_KEY);
  second.resolve(noContent());
  expect(await saved).toBe(true);
  expect(requestBody(fetch, 2)).toEqual({
    [NOTES_STORAGE_KEY]: { entries: { love: null, trust: null } },
  });
});

test('staging everything queues the whole compass, replacing whatever notes and check-ins the account had', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(noContent());
  vi.stubGlobal('fetch', fetch);
  const data = {
    ...session.data,
    [NOTES_STORAGE_KEY]: JSON.stringify({ love: { reflection: 'From this device' } }),
    [CHECK_INS_STORAGE_KEY]: JSON.stringify({ [TODAY]: { general: { love: 4 } } }),
  };
  const account = createAccountStorage({ ...session, data }, vi.fn());
  expect(account.hasPendingChanges()).toBe(false);
  account.stageAll();
  expect(await account.save()).toBe(true);
  expect(requestBody(fetch, 0)).toEqual({
    ...session.data,
    ...everyEntryCleared({
      [NOTES_STORAGE_KEY]: { love: { reflection: 'From this device' } },
      [CHECK_INS_STORAGE_KEY]: { [TODAY]: { general: { love: 4 } } },
    }),
  });

  const empty = createAccountStorage({ ...session, data: {} }, vi.fn());
  empty.stageAll();
  await empty.save();
  expect(requestBody(fetch, 1), 'with nothing to move, everything is cleared').toEqual({
    [SELECTION_STORAGE_KEY]: null,
    [CORE_STORAGE_KEY]: null,
    ...everyEntryCleared(),
  });
});
