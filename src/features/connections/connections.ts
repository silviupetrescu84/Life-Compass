import { CONNECTION_TYPES, valueById } from '../values/values.data';
import type { ConnectionType, Value } from '../values/values.types';

/** Each kind of connection as the legend names it. */
export const CONNECTION_LABELS: Readonly<Record<ConnectionType, string>> = {
  reinforces: 'Reinforces',
  complements: 'Complements',
  tension: 'Potential tension',
};

/** What the question mark on a line asks, for two values connected in this way. */
export const CONNECTION_QUESTIONS: Readonly<Record<ConnectionType, (a: string, b: string) => string>> = {
  reinforces: (a, b) => `How ${a} and ${b} reinforce each other`,
  complements: (a, b) => `How ${a} and ${b} complement each other`,
  tension: (a, b) => `How ${a} and ${b} can be in tension`,
};

/** A value connected to the one in the centre. */
export interface ConnectedValue {
  readonly value: Value;
  readonly type: ConnectionType;
  readonly explanation: string;
}

/**
 * The values connected to `value`, grouped by kind in the order of CONNECTION_TYPES, so lines of one colour
 * sit together. Connections to values that are not in the library are left out.
 */
export function connectedValues(value: Value): ConnectedValue[] {
  return CONNECTION_TYPES.flatMap((type) =>
    value.connections
      .filter((connection) => connection.type === type)
      .flatMap(({ valueId, explanation }) => {
        const connected = valueById(valueId);
        return connected ? [{ value: connected, type, explanation }] : [];
      }),
  );
}

/** A point on the map, in percent of its width (x) and height (y), from its top left corner. */
export interface MapPoint {
  readonly x: number;
  readonly y: number;
}

/** The centre of the map, where the value in the centre sits, in percent of its width and height. */
export const MAP_CENTRE = 50;
/** How far the ring of connected values is from the centre, in percent of the map's width and height. */
const RING = { x: 38, y: 40 };
/** How far along each line, from the centre, its question mark sits. */
const QUESTION_SHARE = 0.5;

const round = (percent: number) => Math.round(percent * 100) / 100;

/** Where a connected value sits on the map, and where the question mark on its line sits. */
export interface RingPosition {
  readonly node: MapPoint;
  readonly question: MapPoint;
}

/**
 * Where the connected value at `index` of `count` sits: they are evenly spaced on a ring around the centre,
 * starting at the top and going clockwise.
 */
export function ringPosition(index: number, count: number): RingPosition {
  const angle = -Math.PI / 2 + (2 * Math.PI * index) / count;
  const along = (share: number): MapPoint => ({
    x: round(MAP_CENTRE + RING.x * share * Math.cos(angle)),
    y: round(MAP_CENTRE + RING.y * share * Math.sin(angle)),
  });
  return { node: along(1), question: along(QUESTION_SHARE) };
}
