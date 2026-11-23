import { CONFLICTS_STORAGE_KEY } from '../../shared/compass-data.ts';
import { createEntryStore } from '../../shared/entry-store.ts';
import { browserStorage } from '../../shared/storage.ts';
import { isValueId } from '../values/values.data.ts';
import { MAX_NOTE_LENGTH } from '../values/values.notes.ts';

export const CONFLICT_FIELDS = ['difficult', 'honor'] as const;
export type ConflictField = (typeof CONFLICT_FIELDS)[number];
/** What someone wrote about two values: when they are hard to balance, and how to honor both. */
export type Conflict = Readonly<Record<ConflictField, string>>;

/** Nothing written yet; a pair with nothing written is not stored. */
export const EMPTY_CONFLICT: Conflict = Object.freeze({ difficult: '', honor: '' });

/** The key for two values, the same either way round: their IDs in order, joined by "+". */
export function pairKey(first: string, second: string): string {
  return [first, second].sort().join('+');
}

/** Two different known values, in order, joined by "+", such as "love+trust". */
export function isPairKey(key: string): boolean {
  const [first, second, ...rest] = key.split('+');
  return rest.length === 0 && isValueId(first) && isValueId(second) && first < second;
}

/** Keeps the answers that are text, each capped in length. */
export function toConflict(input: unknown): Conflict {
  const entry: Partial<Record<ConflictField, unknown>> = typeof input === 'object' && input !== null ? input : {};
  const text = (field: ConflictField) => {
    const value = entry[field];
    return typeof value === 'string' ? value.slice(0, MAX_NOTE_LENGTH) : '';
  };
  return { difficult: text('difficult'), honor: text('honor') };
}

const sameConflict = (a: Conflict, b: Conflict) => CONFLICT_FIELDS.every((field) => a[field] === b[field]);

// What someone wrote about pairs of values that pull against each other, kept by pair. Like notes, edits
// stay unsaved until save(), and a pair is kept even if one of its values leaves the compass.
export function createConflicts(storage = browserStorage()) {
  const store = createEntryStore(storage, {
    key: CONFLICTS_STORAGE_KEY,
    isId: isPairKey,
    toEntry: toConflict,
    isEmpty: (conflict) => sameConflict(conflict, EMPTY_CONFLICT),
    same: sameConflict,
  });
  return {
    /** What was written about a pair, including unsaved edits. */
    get: (pair: string): Conflict => store.get(pair) ?? EMPTY_CONFLICT,
    edit: store.edit,
    unsavedPairs: store.unsavedIds,
    save: store.save,
    clear: store.clear,
    isPersistenceAvailable: store.isPersistenceAvailable,
  };
}

export type Conflicts = ReturnType<typeof createConflicts>;
