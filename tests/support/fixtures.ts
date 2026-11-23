import type { AreaAverages } from '../../src/features/check-ins/check-ins';
import { DEFAULT_NOTE, type ValueNote } from '../../src/features/values/values.notes';
import { ENTRY_KEYS, type EntryKey } from '../../src/shared/compass-data';
import { PASSWORD_MAX_LENGTH } from '../../src/shared/credentials';

/** Six real value IDs; their names are `SIX_VALUES` in ./app. */
export const SIX_VALUE_IDS = ['love', 'trust', 'kindness', 'patience', 'honesty', 'courage'] as const;

/** The six values all at one rating, as an area of a check-in. */
export const sixValuesAt = (rating: number): Record<string, number> =>
  Object.fromEntries(SIX_VALUE_IDS.map((id) => [id, rating]));

/** Averages for someone who has not checked in: none in any area. */
export const NO_AVERAGES: AreaAverages = { general: {}, relationships: {}, health: {}, work: {}, leisure: {} };

/** A value's note with these parts filled in and the rest empty, as it is saved. */
export const note = (changes: Partial<ValueNote>): ValueNote => ({ ...DEFAULT_NOTE, ...changes });

/** Each breaks one signup rule: too short, no uppercase letter, no special character, too long. */
export const INVALID_SIGNUP_PASSWORDS = [
  'Abcdef!',
  'abcdefg!',
  'Abcdefg ',
  'A!' + 'b'.repeat(PASSWORD_MAX_LENGTH - 1),
] as const;

/**
 * How a save that replaces every collection (notes, check-ins, and the rest) looks: each cleared first,
 * then given these entries, or none.
 */
export const everyEntryCleared = (entries: Partial<Record<EntryKey, Record<string, unknown>>> = {}) =>
  Object.fromEntries(ENTRY_KEYS.map((key) => [key, { clear: true, entries: entries[key] ?? {} }]));
