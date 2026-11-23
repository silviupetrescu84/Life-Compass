import { pick, seededRandom } from '../../shared/random';
import type { Value } from './values.types';

/** How many of a value's actions are suggested each day. */
export const DAILY_ACTION_COUNT = 3;

/**
 * A value's suggested actions for a day. The day and the value decide the choice, so it stays the same all
 * day, before and after signing in or out, and on every device; the next day brings a new choice.
 */
export function dailyActions(value: Value, day: string): readonly string[] {
  return pick(value.actions, DAILY_ACTION_COUNT, seededRandom(`${day}:${value.id}`));
}
