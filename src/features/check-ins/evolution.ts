import { averageRating } from '../../shared/ratings';
import { addDays, daysBetween, fromDayKey, toDayKey } from '../../shared/days';

export const PERIODS = [
  'this-week',
  'last-7-days',
  'last-30-days',
  'last-3-months',
  'last-6-months',
  'last-year',
  'all-time',
  'custom',
] as const;
export type Period = (typeof PERIODS)[number];
/** Periods worked out from today; a custom one is chosen by the user. */
export type RelativePeriod = Exclude<Period, 'custom'>;

export const PERIOD_LABELS: Record<Period, string> = {
  'this-week': 'This week',
  'last-7-days': 'Last 7 days',
  'last-30-days': 'Last 30 days',
  'last-3-months': 'Last 3 months',
  'last-6-months': 'Last 6 months',
  'last-year': 'Last year',
  'all-time': 'All time',
  custom: 'Custom',
};

/** The period shown first. */
export const DEFAULT_PERIOD: RelativePeriod = 'last-7-days';

/** The most points drawn; longer periods are grouped into runs of days, each point their average. */
export const MAX_POINTS = 200;

/** The days from `from` to `to`, both included. */
export interface DayRange {
  readonly from: string;
  readonly to: string;
}

/** The same day of the month `months` before `day`, or that month's last day when it is shorter. */
function monthsBefore(day: string, months: number): string {
  const date = fromDayKey(day);
  const target = new Date(date.getFullYear(), date.getMonth() - months, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(date.getDate(), lastDay));
  return toDayKey(target);
}

/**
 * The days a period covers. Periods end today, except this week, which runs from Monday to Sunday.
 * All time starts at the first check-in, or today if there is none.
 */
export function periodRange(period: RelativePeriod, today: string, firstDay: string | undefined): DayRange {
  const months = { 'last-3-months': 3, 'last-6-months': 6, 'last-year': 12 } as const;
  switch (period) {
    case 'this-week': {
      const monday = addDays(today, -((fromDayKey(today).getDay() + 6) % 7));
      return { from: monday, to: addDays(monday, 6) };
    }
    case 'last-7-days':
      return { from: addDays(today, -6), to: today };
    case 'last-30-days':
      return { from: addDays(today, -29), to: today };
    case 'last-3-months':
    case 'last-6-months':
    case 'last-year':
      return { from: addDays(monthsBefore(today, months[period]), 1), to: today };
    case 'all-time':
      return { from: firstDay ?? today, to: today };
  }
}

/** One point on the chart: the average rating of the days from `from` to `to` that were rated. */
export interface EvolutionPoint {
  readonly from: string;
  readonly to: string;
  readonly rating: number;
  /** How many of those days were rated. */
  readonly count: number;
}

export interface Evolution {
  readonly range: DayRange;
  /** How many days each point covers: 1 unless the range has more than MAX_POINTS days. */
  readonly daysPerPoint: number;
  /** One slot per run of days, in order, with `null` where no day was rated, so the line breaks there. */
  readonly points: readonly (EvolutionPoint | null)[];
}

/**
 * A value's ratings over a range. The range is split into equal runs of days, from its first day, so
 * there are at most MAX_POINTS; the last run may be shorter.
 */
export function evolution(history: ReadonlyMap<string, number>, range: DayRange): Evolution {
  const days = daysBetween(range.from, range.to) + 1;
  const daysPerPoint = Math.ceil(days / MAX_POINTS);
  const points = Array.from({ length: Math.ceil(days / daysPerPoint) }, (_, index): EvolutionPoint | null => {
    const from = addDays(range.from, index * daysPerPoint);
    const last = addDays(from, daysPerPoint - 1);
    const to = last < range.to ? last : range.to;
    const ratings = [...history].filter(([day]) => day >= from && day <= to).map(([, rating]) => rating);
    const rating = averageRating(ratings);
    return rating === undefined ? null : { from, to, rating, count: ratings.length };
  });
  return { range, daysPerPoint, points };
}
