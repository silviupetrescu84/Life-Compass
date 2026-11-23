export const SELECTION_STORAGE_KEY = 'life-compass.selected-value-ids';
export const CORE_STORAGE_KEY = 'life-compass.core-value-ids';
export const NOTES_STORAGE_KEY = 'life-compass.value-notes';
export const CHECK_INS_STORAGE_KEY = 'life-compass.check-ins';
export const DONE_ACTIONS_STORAGE_KEY = 'life-compass.done-actions';
export const CONFLICTS_STORAGE_KEY = 'life-compass.value-conflicts';

export const COMPASS_STORAGE_KEYS = [
  SELECTION_STORAGE_KEY,
  CORE_STORAGE_KEY,
  NOTES_STORAGE_KEY,
  CHECK_INS_STORAGE_KEY,
  DONE_ACTIONS_STORAGE_KEY,
  CONFLICTS_STORAGE_KEY,
] as const;
export type CompassStorageKey = (typeof COMPASS_STORAGE_KEYS)[number];
export type CompassData = Partial<Record<CompassStorageKey, string>>;

/** The value selections, saved whole. */
export const SELECTION_KEYS = [SELECTION_STORAGE_KEY, CORE_STORAGE_KEY] as const;
export type SelectionChanges = Partial<Record<(typeof SELECTION_KEYS)[number], string | null>>;

/**
 * Collections saved entry by entry (notes per value; check-ins and actions done per day; conflicts per pair
 * of values), so edits made on different devices to different entries are all kept.
 */
export const ENTRY_KEYS = [
  NOTES_STORAGE_KEY,
  CHECK_INS_STORAGE_KEY,
  DONE_ACTIONS_STORAGE_KEY,
  CONFLICTS_STORAGE_KEY,
] as const;
export type EntryKey = (typeof ENTRY_KEYS)[number];
/** Changed entries, with `null` for removed ones; `clear` first removes every entry. */
export type EntryChanges = { clear?: boolean; entries: Record<string, unknown> };
export type CompassChanges = SelectionChanges & Partial<Record<EntryKey, EntryChanges>>;

export interface AccountSession {
  accountId: number;
  email: string;
  /** What the person is called, as friends see it; empty for accounts made before names were asked for. */
  name: string;
  /** How many people are asking to be friends, when the session began. */
  friendRequests: number;
  data: CompassData;
}

export function isCompassStorageKey(key: string): key is CompassStorageKey {
  return (COMPASS_STORAGE_KEYS as readonly string[]).includes(key);
}

export function isEntryKey(key: string): key is EntryKey {
  return (ENTRY_KEYS as readonly string[]).includes(key);
}

/** Whether any values are chosen or any notes written; an empty selection saved as `[]` does not count. */
export function hasCompassData(data: CompassData): boolean {
  return COMPASS_STORAGE_KEYS.some((key) => {
    const value = data[key];
    if (value === undefined) return false;
    try {
      const parsed: unknown = JSON.parse(value);
      return typeof parsed === 'object' && parsed !== null && Object.keys(parsed).length > 0;
    } catch {
      return false;
    }
  });
}
