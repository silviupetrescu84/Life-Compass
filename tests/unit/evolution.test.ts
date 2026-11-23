import { expect, test } from 'vitest';
import { addDays, daysBetween } from '../../src/shared/days';
import {
  DEFAULT_PERIOD,
  evolution,
  MAX_POINTS,
  PERIOD_LABELS,
  PERIODS,
  periodRange,
  type DayRange,
} from '../../src/features/check-ins/evolution';
import { averageRating } from '../../src/shared/ratings';

const TODAY = '2026-11-21';

test('days can be counted forwards and backwards across months, years, and daylight saving changes', () => {
  expect(addDays('2026-11-21', 1)).toBe('2026-11-22');
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  expect(addDays('2028-03-01', -1), 'a leap year').toBe('2028-02-29');
  expect(daysBetween('2026-11-21', '2026-11-21')).toBe(0);
  expect(daysBetween('2025-11-21', '2026-11-21')).toBe(365);
  // Most of Europe and North America change their clocks in March and October or November.
  expect(daysBetween('2026-03-01', '2026-04-01')).toBe(31);
  expect(daysBetween('2026-10-01', '2026-11-30')).toBe(60);
  expect(daysBetween('2026-11-22', '2026-11-21')).toBe(-1);
  expect(averageRating([])).toBe(undefined);
  expect(averageRating([4, 5])).toBe(4.5);
});

test('each period covers the days up to today, except this week, which runs Monday to Sunday', () => {
  expect(PERIODS.map((period) => PERIOD_LABELS[period])).toStrictEqual([
    'This week',
    'Last 7 days',
    'Last 30 days',
    'Last 3 months',
    'Last 6 months',
    'Last year',
    'All time',
    'Custom',
  ]);
  expect(DEFAULT_PERIOD).toBe('last-7-days');
  const range = (from: string, to = TODAY): DayRange => ({ from, to });
  expect(periodRange('this-week', TODAY, undefined), 'a Saturday').toStrictEqual(range('2026-11-16', '2026-11-22'));
  expect(periodRange('this-week', '2026-11-16', undefined), 'a Monday').toStrictEqual(
    range('2026-11-16', '2026-11-22'),
  );
  expect(periodRange('this-week', '2026-11-22', undefined), 'a Sunday').toStrictEqual(
    range('2026-11-16', '2026-11-22'),
  );
  expect(periodRange('last-7-days', TODAY, undefined)).toStrictEqual(range('2026-11-15'));
  expect(periodRange('last-30-days', TODAY, undefined)).toStrictEqual(range('2026-10-23'));
  expect(periodRange('last-3-months', TODAY, undefined)).toStrictEqual(range('2026-08-22'));
  expect(periodRange('last-6-months', TODAY, undefined)).toStrictEqual(range('2026-05-22'));
  expect(periodRange('last-year', TODAY, undefined)).toStrictEqual(range('2025-11-22'));
  expect(periodRange('last-3-months', '2026-05-31', undefined), 'February is shorter').toStrictEqual(
    range('2026-03-01', '2026-05-31'),
  );
  expect(periodRange('last-year', '2028-02-29', undefined), 'from a leap day').toStrictEqual(
    range('2027-03-01', '2028-02-29'),
  );
  expect(periodRange('all-time', TODAY, '2024-01-10')).toStrictEqual(range('2024-01-10'));
  expect(periodRange('all-time', TODAY, undefined), 'nothing rated yet').toStrictEqual(range(TODAY));
});

test('up to 200 days, each day is a point; days not rated leave gaps', () => {
  const history = new Map([
    ['2026-11-15', 4],
    ['2026-11-17', 2],
    ['2026-11-18', 3],
    ['2026-11-30', 1],
  ]);
  const week = evolution(history, { from: '2026-11-15', to: TODAY });
  expect(week.daysPerPoint).toBe(1);
  expect(week.points).toStrictEqual([
    { from: '2026-11-15', to: '2026-11-15', rating: 4, count: 1 },
    null,
    { from: '2026-11-17', to: '2026-11-17', rating: 2, count: 1 },
    { from: '2026-11-18', to: '2026-11-18', rating: 3, count: 1 },
    null,
    null,
    null,
  ]);

  const exactly = evolution(history, { from: addDays(TODAY, -(MAX_POINTS - 1)), to: TODAY });
  expect([exactly.daysPerPoint, exactly.points.length]).toStrictEqual([1, 200]);
});

test('longer ranges are grouped into equal runs of days, each point their average: a year has 183 points', () => {
  const history = new Map([
    ['2025-11-22', 5],
    ['2025-11-23', 2],
    ['2025-11-26', 4],
    ['2026-11-21', 3],
  ]);
  const year = evolution(history, { from: '2025-11-22', to: TODAY });
  expect([year.daysPerPoint, year.points.length]).toStrictEqual([2, 183]);
  expect(year.points.slice(0, 3)).toStrictEqual([
    { from: '2025-11-22', to: '2025-11-23', rating: 3.5, count: 2 },
    null,
    { from: '2025-11-26', to: '2025-11-27', rating: 4, count: 1 },
  ]);
  expect(year.points.at(-1), 'the last run is cut short at the end of the range').toStrictEqual({
    from: TODAY,
    to: TODAY,
    rating: 3,
    count: 1,
  });

  const justOver = evolution(new Map(), { from: addDays(TODAY, -MAX_POINTS), to: TODAY });
  expect([justOver.daysPerPoint, justOver.points.length], '201 days').toStrictEqual([2, 101]);
  expect(justOver.points.every((point) => point === null)).toBe(true);
  const longest = evolution(new Map(), { from: '2016-01-01', to: TODAY });
  expect(longest.points.length).toBeLessThanOrEqual(MAX_POINTS);
});
