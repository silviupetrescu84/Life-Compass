import { CHECK_INS_STORAGE_KEY } from '../../shared/compass-data.ts';
import { createEntryStore } from '../../shared/entry-store.ts';
import { averageRating, isRating, MAX_RATING, type Rating } from '../../shared/ratings.ts';
import { isDayKey, toDayKey } from '../../shared/days.ts';
import { browserStorage } from '../../shared/storage.ts';
import { isValueId } from '../values/values.data.ts';

/** The parts of life a day is checked in for; General is the day as a whole. */
export const AREAS = ['general', 'relationships', 'health', 'work', 'leisure'] as const;
export type Area = (typeof AREAS)[number];
export const AREA_LABELS: Record<Area, string> = {
  general: 'General',
  relationships: 'Relationships',
  health: 'Health',
  work: 'Work',
  leisure: 'Leisure',
};

export function isArea(key: string): key is Area {
  return (AREAS as readonly string[]).includes(key);
}

/** How well each value was lived in one area on one day, by value ID. */
export type AreaRatings = Readonly<Partial<Record<string, Rating>>>;
/** One day's check-in: ratings for each area checked in. */
export type DayCheckIn = Readonly<Partial<Record<Area, AreaRatings>>>;

/** A day without a check-in shows every value at this rating, ready to save as it is. */
export const NEW_DAY_RATING: Rating = MAX_RATING;

/** Keeps the ratings of known values; anything else in saved or sent data is dropped. */
export function toAreaRatings(input: unknown): AreaRatings {
  if (typeof input !== 'object' || input === null) return {};
  return Object.fromEntries(Object.entries(input).filter(([id, rating]) => isValueId(id) && isRating(rating)));
}

/**
 * Keeps the ratings of known areas and values, dropping areas without any. A day saved before areas
 * existed held its ratings directly, with no area; those ratings count as General.
 */
export function toDayCheckIn(input: unknown): DayCheckIn {
  if (typeof input !== 'object' || input === null) return {};
  const entries = Object.entries(input);
  if (!entries.some(([key]) => isArea(key))) return toDayCheckIn({ general: input });
  return Object.fromEntries(
    entries
      .filter(([key]) => isArea(key))
      .map(([area, ratings]) => [area, toAreaRatings(ratings)] as const)
      .filter(([, ratings]) => Object.keys(ratings).length > 0),
  );
}

/** Each value's average rating in each area, by area then value ID; a value never rated in an area has none. */
export type AreaAverages = Readonly<Record<Area, Readonly<Partial<Record<string, number>>>>>;

/** The average rating of each of `ids` in each area over these days, counting only the days it was rated. */
export function areaAverages(days: readonly DayCheckIn[], ids: readonly string[]): AreaAverages {
  const averagesIn = (area: Area) =>
    Object.fromEntries(
      ids.flatMap((id) => {
        const average = averageRating(days.flatMap((day) => day[area]?.[id] ?? []));
        return average === undefined ? [] : [[id, average]];
      }),
    );
  return {
    general: averagesIn('general'),
    relationships: averagesIn('relationships'),
    health: averagesIn('health'),
    work: averagesIn('work'),
    leisure: averagesIn('leisure'),
  };
}

function sameRatings(a: AreaRatings = {}, b: AreaRatings = {}): boolean {
  const ids = Object.keys(a);
  return ids.length === Object.keys(b).length && ids.every((id) => a[id] === b[id]);
}

const sameCheckIn = (a: DayCheckIn, b: DayCheckIn): boolean => AREAS.every((area) => sameRatings(a[area], b[area]));

// Check-ins are keyed by day, then area. Every member is an arrow function, so it can be handed on. A day
// keeps the ratings of values that later leave the compass, so they return if chosen again. Each value's
// overall rating in an area is the average of the days it was rated there.
export function createCheckIns(storage = browserStorage(), now: () => Date = () => new Date()) {
  const store = createEntryStore(storage, {
    key: CHECK_INS_STORAGE_KEY,
    isId: isDayKey,
    toEntry: toDayCheckIn,
    isEmpty: (checkIn) => Object.keys(checkIn).length === 0,
    same: sameCheckIn,
  });
  const today = (): string => toDayKey(now());
  /** A value's saved ratings in an area by day, oldest first; days it was not rated are left out. */
  const history = (id: string, area: Area): ReadonlyMap<string, Rating> =>
    new Map(
      [...store.savedEntries()]
        .flatMap(([day, checkIn]) => {
          const rating = checkIn[area]?.[id];
          return rating === undefined ? [] : [[day, rating] as const];
        })
        .sort(([a], [b]) => a.localeCompare(b)),
    );

  return {
    today,
    /** The ratings shown for an area on a day: unsaved edits, else the check-in, else NEW_DAY_RATING. */
    ratingsFor: (day: string, area: Area, ids: readonly string[]): Record<string, Rating> => {
      const ratings = store.get(day)?.[area] ?? {};
      return Object.fromEntries(ids.map((id) => [id, ratings[id] ?? NEW_DAY_RATING]));
    },
    /**
     * Records unsaved ratings for an area on a day, keeping the day's other areas and its ratings of
     * other values, saved or not. Future days are ignored.
     */
    edit: (day: string, area: Area, ratings: AreaRatings): void => {
      if (day > today()) return;
      const current = store.get(day) ?? {};
      store.edit(day, { ...current, [area]: { ...current[area], ...ratings } });
    },
    /**
     * The areas checked in on a day, in the order of AREAS. From today on, an area is checked in once each
     * of `ids`, the values held now, has a saved rating there, so a value chosen since still needs one.
     * Earlier days keep counting the values they were checked in with.
     */
    checkedInAreas: (day: string, ids: readonly string[]): readonly Area[] =>
      AREAS.filter((area) => {
        const ratings = store.saved(day)?.[area];
        return ratings !== undefined && (day < today() || ids.every((id) => ratings[id] !== undefined));
      }),
    /** Unsaved changes as days with their changed areas, newest day first. */
    unsaved: (): readonly (readonly [day: string, areas: readonly Area[]])[] =>
      [...store.unsavedIds()]
        .sort()
        .reverse()
        .map((day) => {
          const draft = store.get(day)!;
          const saved = store.saved(day) ?? {};
          return [day, AREAS.filter((area) => !sameRatings(draft[area], saved[area]))] as const;
        }),
    save: store.save,
    clear: store.clear,
    isPersistenceAvailable: store.isPersistenceAvailable,
    /** A value's average rating in an area over the days it was rated there, or undefined if it never was. */
    average: (id: string, area: Area): number | undefined => averageRating([...history(id, area).values()]),
    history,
  };
}

export type CheckIns = ReturnType<typeof createCheckIns>;
