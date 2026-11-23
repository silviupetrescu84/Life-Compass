import { createJsonStorage, type KeyValueStorage } from './storage.ts';

export interface EntryStoreOptions<T> {
  /** The storage key holding every entry as one JSON object, keyed by ID. */
  readonly key: string;
  /** Which IDs may be stored; others are dropped when loading and ignored when editing. */
  readonly isId: (id: string) => boolean;
  /** Turns saved or edited data into a valid entry for the ID it is stored under. */
  readonly toEntry: (input: unknown, id: string) => T;
  /** Entries with nothing in them are not stored. */
  readonly isEmpty: (entry: T) => boolean;
  readonly same: (a: T, b: T) => boolean;
}

// Entries keyed by ID, such as notes per value or check-ins per day. Every member is an arrow function, so
// stores built on this one can hand them on without binding. Edits stay in memory as drafts
// until save() writes all of them at once. Blocked or full storage never breaks the app: entries then
// last for this visit only, and isPersistenceAvailable() says so.
export function createEntryStore<T>(
  storage: KeyValueStorage | undefined,
  { key, isId, toEntry, isEmpty, same }: EntryStoreOptions<T>,
) {
  const store = createJsonStorage(storage);
  const saved = new Map<string, T>();
  const drafts = new Map<string, T>();
  const data = store.read(key);
  if (typeof data === 'object' && data !== null && !Array.isArray(data)) {
    for (const [id, input] of Object.entries(data)) {
      if (!isId(id)) continue;
      const entry = toEntry(input, id);
      if (!isEmpty(entry)) saved.set(id, entry);
    }
  }

  function persist(): void {
    if (saved.size === 0) store.remove(key);
    else store.write(key, Object.fromEntries(saved));
  }
  // Normalize outdated IDs and malformed entries, and detect unavailable storage early.
  persist();

  return {
    /** The entry as the user currently sees it, including unsaved edits; undefined if there is none. */
    get: (id: string): T | undefined => drafts.get(id) ?? saved.get(id),
    /** The entry as last saved, without unsaved edits. */
    saved: (id: string): T | undefined => saved.get(id),
    /** Every saved entry, without unsaved edits. */
    savedEntries: (): ReadonlyMap<string, T> => new Map(saved),
    /** Records an unsaved edit. Editing back to the saved entry leaves nothing to save. */
    edit: (id: string, input: T): void => {
      if (!isId(id)) return;
      const next = toEntry(input, id);
      const current = saved.get(id);
      if (current === undefined ? isEmpty(next) : same(next, current)) drafts.delete(id);
      else drafts.set(id, next);
    },
    unsavedIds: (): ReadonlySet<string> => new Set(drafts.keys()),
    /** Saves every unsaved edit in one storage write; empty entries are removed. */
    save: (): void => {
      for (const [id, entry] of drafts) {
        if (isEmpty(entry)) saved.delete(id);
        else saved.set(id, entry);
      }
      drafts.clear();
      persist();
    },
    clear: (): void => {
      saved.clear();
      drafts.clear();
      store.remove(key);
    },
    isPersistenceAvailable: store.isAvailable,
  };
}

export type EntryStore<T> = ReturnType<typeof createEntryStore<T>>;
