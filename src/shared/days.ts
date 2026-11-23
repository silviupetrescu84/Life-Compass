// Days are local calendar dates written as YYYY-MM-DD, so they sort in order as text and mean the same
// day wherever they are stored.

const DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** The local calendar day of `date`, written as YYYY-MM-DD; days sort in order as text. */
export function toDayKey(date: Date): string {
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Local midnight at the start of a YYYY-MM-DD day. */
export function fromDayKey(day: string): Date {
  const [, year, month, date] = DAY_PATTERN.exec(day)!.map(Number);
  return new Date(year!, month! - 1, date);
}

/** The day `count` days after `day`, or before it when `count` is negative. */
export function addDays(day: string, count: number): string {
  const date = fromDayKey(day);
  date.setDate(date.getDate() + count);
  return toDayKey(date);
}

/** How many days `to` is after `from`; a daylight saving change still counts as a whole day. */
export function daysBetween(from: string, to: string): number {
  return Math.round((fromDayKey(to).getTime() - fromDayKey(from).getTime()) / 86_400_000);
}

/** A real calendar day written as YYYY-MM-DD, such as 2026-02-28 but not 2026-02-30. */
export function isDayKey(day: string): boolean {
  return DAY_PATTERN.test(day) && toDayKey(fromDayKey(day)) === day;
}

const DAY_FORMAT = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

/** A day as people say it, such as "Saturday 21 November". */
export function formatDay(day: string): string {
  return DAY_FORMAT.format(fromDayKey(day));
}
