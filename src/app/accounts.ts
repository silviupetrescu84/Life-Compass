import {
  CORE_STORAGE_KEY,
  ENTRY_KEYS,
  isCompassStorageKey,
  isEntryKey,
  SELECTION_STORAGE_KEY,
  type AccountSession,
  type CompassChanges,
  type CompassData,
  type EntryChanges,
  type EntryKey,
} from '../shared/compass-data';
import { REQUEST_FAILED_MESSAGE } from '../shared/errors';

export async function accountRequest<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`/api/${path}`, options).catch(() => {
    throw new Error('Could not connect to Life Compass. Try again.');
  });
  if (!response.ok) {
    const { error } = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(error ?? REQUEST_FAILED_MESSAGE);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

/** Headers for a request as this account; the server refuses one for any other account than the session's. */
export const accountHeaders = (accountId: number) => ({
  'Content-Type': 'application/json',
  'X-Life-Compass-Account': String(accountId),
});

function combineEntries(previous: EntryChanges | undefined, next: EntryChanges): EntryChanges {
  if (!previous || next.clear) return next;
  return { clear: previous.clear, entries: { ...previous.entries, ...next.entries } };
}

export function createAccountStorage(
  session: AccountSession,
  onStatus: (state: 'saving' | 'saved' | 'failed', error?: unknown) => void,
) {
  const data: CompassData = { ...session.data };
  const headers = accountHeaders(session.accountId);
  let pending: CompassChanges = {};
  let saving: Promise<boolean> | undefined;

  async function flush(): Promise<boolean> {
    while (Object.keys(pending).length) {
      const batch = pending;
      pending = {};
      onStatus('saving');
      try {
        await accountRequest('compass', { method: 'PUT', headers, body: JSON.stringify(batch) });
      } catch (error) {
        // Keep the failed batch for the next save, with newer changes on top of it.
        const newer = pending;
        pending = { ...batch, ...newer };
        for (const key of ENTRY_KEYS) {
          const newerEntries = newer[key];
          if (newerEntries) pending[key] = combineEntries(batch[key], newerEntries);
        }
        onStatus('failed', error);
        return false;
      }
    }
    onStatus('saved');
    return true;
  }

  function selectionChanged(): void {
    // Selection and confirmation belong to the same update, including when either is cleared.
    pending[SELECTION_STORAGE_KEY] = data[SELECTION_STORAGE_KEY] ?? null;
    pending[CORE_STORAGE_KEY] = data[CORE_STORAGE_KEY] ?? null;
  }

  /** Queues the entries that differ between the stored collection and its new value; removed ones as null. */
  function stageEntries(key: EntryKey, value: string | undefined): void {
    const previous = JSON.parse(data[key] ?? '{}') as Record<string, unknown>;
    const next = JSON.parse(value ?? '{}') as Record<string, unknown>;
    const entries = Object.fromEntries(
      [...new Set([...Object.keys(previous), ...Object.keys(next)])]
        .filter((id) => JSON.stringify(previous[id]) !== JSON.stringify(next[id]))
        .map((id) => [id, next[id] ?? null]),
    );
    if (Object.keys(entries).length) pending[key] = combineEntries(pending[key], { entries });
  }

  return {
    storage: {
      getItem: (key: string): string | null => (isCompassStorageKey(key) ? (data[key] ?? null) : null),
      setItem(key: string, value: string): void {
        if (!isCompassStorageKey(key)) return;
        if (isEntryKey(key)) stageEntries(key, value);
        data[key] = value;
        if (!isEntryKey(key)) selectionChanged();
      },
      removeItem(key: string): void {
        if (!isCompassStorageKey(key)) return;
        if (isEntryKey(key)) stageEntries(key, undefined);
        delete data[key];
        if (!isEntryKey(key)) selectionChanged();
      },
    },
    /** Removes every note and check-in from the account, including any saved from another device. */
    clearEntries(): void {
      for (const key of ENTRY_KEYS) pending[key] = { clear: true, entries: {} };
    },
    discardInitializationWrites(): void {
      pending = {};
    },
    /** Queues everything for saving, such as a compass brought from this device into an account. */
    stageAll(): void {
      selectionChanged();
      for (const key of ENTRY_KEYS) {
        pending[key] = { clear: true, entries: JSON.parse(data[key] ?? '{}') as Record<string, unknown> };
      }
    },
    save(): Promise<boolean> {
      saving ??= Promise.resolve()
        .then(flush)
        .finally(() => {
          saving = undefined;
        });
      return saving;
    },
    hasPendingChanges: () => Boolean(saving) || Object.keys(pending).length > 0,
    logout: () => accountRequest<void>('logout', { method: 'POST', headers }),
  };
}
