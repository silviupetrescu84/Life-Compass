import { DONE_ACTIONS_STORAGE_KEY } from '../../shared/compass-data.ts';
import { isDayKey, toDayKey } from '../../shared/days.ts';
import { createEntryStore } from '../../shared/entry-store.ts';
import { browserStorage } from '../../shared/storage.ts';
import { isValueId } from './values.data.ts';

/** Each value can have up to this many actions done on a day. */
export const MAX_DONE_ACTIONS = 5;
export const MAX_DONE_ACTION_LENGTH = 200;

/** What someone did for each value on one day, by value ID. */
export type DayActions = Readonly<Partial<Record<string, readonly string[]>>>;

/** Keeps actions that are text, trimmed and not empty, without repeats, up to the limit, each capped. */
function toActionList(input: unknown): readonly string[] {
  if (!Array.isArray(input)) return [];
  const texts = input
    .filter((action): action is string => typeof action === 'string')
    .map((action) => action.trim().slice(0, MAX_DONE_ACTION_LENGTH))
    .filter((action) => action !== '');
  return [...new Set(texts)].slice(0, MAX_DONE_ACTIONS);
}

/** Keeps the actions of known values; values with none are left out. */
export function toDayActions(input: unknown): DayActions {
  if (typeof input !== 'object' || input === null) return {};
  return Object.fromEntries(
    Object.entries(input)
      .filter(([id]) => isValueId(id))
      .map(([id, actions]) => [id, toActionList(actions)] as const)
      .filter(([, actions]) => actions.length > 0),
  );
}

function sameActions(a: DayActions, b: DayActions): boolean {
  const ids = Object.keys(a);
  return ids.length === Object.keys(b).length && ids.every((id) => a[id]?.join('\n') === b[id]?.join('\n'));
}

// The actions someone did for each value, kept by day. Only today's can change: adding or removing one is
// saved at once, and earlier days stay as they were, as a record of how each value was lived.
export function createDoneActions(storage = browserStorage(), now: () => Date = () => new Date()) {
  const store = createEntryStore(storage, {
    key: DONE_ACTIONS_STORAGE_KEY,
    isId: isDayKey,
    toEntry: toDayActions,
    isEmpty: (actions) => Object.keys(actions).length === 0,
    same: sameActions,
  });
  const today = (): string => toDayKey(now());
  const forDay = (day: string, id: string): readonly string[] => store.get(day)?.[id] ?? [];

  function setToday(id: string, actions: readonly string[]): void {
    store.edit(today(), { ...store.get(today()), [id]: actions });
    store.save();
  }

  return {
    today,
    /** What was done for a value on a day, in the order recorded. */
    forDay,
    /** Records an action done today; false if it is empty, already recorded, or today already has the most. */
    add: (id: string, text: string): boolean => {
      const action = text.trim();
      const actions = forDay(today(), id);
      if (action === '' || actions.includes(action) || actions.length >= MAX_DONE_ACTIONS) return false;
      setToday(id, [...actions, action]);
      return true;
    },
    /** Removes one of today's actions; earlier days cannot change. */
    remove: (id: string, text: string): void =>
      setToday(
        id,
        forDay(today(), id).filter((action) => action !== text),
      ),
    clear: store.clear,
    isPersistenceAvailable: store.isPersistenceAvailable,
  };
}

export type DoneActions = ReturnType<typeof createDoneActions>;
