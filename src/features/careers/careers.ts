import library from '../../../life_compass_careers.json' with { type: 'json' };
import { isValueId } from '../values/values.data';
import type { Value } from '../values/values.types';

export interface Career {
  readonly id: string;
  readonly title: string;
  /** The kind of work, such as "Health & Care". */
  readonly field: string;
  readonly description: string;
  /** The IDs of values this work often lets people express. */
  readonly values: readonly string[];
}

/** The careers in the library; links to values it does not know are dropped. */
export const careers: readonly Career[] = library.careers.map((career) => ({
  ...career,
  values: career.values.filter(isValueId),
}));

/** What the links between careers and values are, and are not, from the library. */
export const careersNote: string = library.description;

/** A career is suggested only when it shares at least this many of someone's values. */
export const MIN_SHARED_VALUES = 4;

/** A career and which of someone's values it links to. */
export interface CareerMatch {
  readonly career: Career;
  /** The values it shares, in the order they were given. */
  readonly shared: readonly Value[];
}

/**
 * The careers sharing at least MIN_SHARED_VALUES of `values`, those sharing the most first; careers sharing
 * as many keep the library's order.
 */
export function careersFor(values: readonly Value[]): CareerMatch[] {
  return careers
    .map((career) => ({ career, shared: values.filter((value) => career.values.includes(value.id)) }))
    .filter(({ shared }) => shared.length >= MIN_SHARED_VALUES)
    .sort((a, b) => b.shared.length - a.shared.length);
}
