import library from '../../../life_compass_intrinsic_values.json' with { type: 'json' };
import type { ConnectionType, Value, ValueCategory, ValueConnection } from './values.types';

/** The kinds of connection, in the order they are shown. */
export const CONNECTION_TYPES: readonly ConnectionType[] = ['reinforces', 'complements', 'tension'];

const isConnectionType = (type: string): type is ConnectionType => CONNECTION_TYPES.some((known) => known === type);

// The library's connections are typed as any text, so each is checked to be a known kind.
export const values: readonly Value[] = library.values.map((value) => ({
  ...value,
  connections: value.connections.filter((connection): connection is ValueConnection =>
    isConnectionType(connection.type),
  ),
}));

/** What each kind of connection means, from the library. */
export const connectionMeanings: Readonly<Record<ConnectionType, string>> = library.valueNetwork.relationshipTypes;
/** What the connections are, and are not, from the library. */
export const connectionsNote: string = library.valueNetwork.description;

// Map insertion order preserves the categories and values in the source library.
const grouped = new Map<string, Value[]>();
for (const value of values) {
  const category = grouped.get(value.category) ?? [];
  category.push(value);
  grouped.set(value.category, category);
}

export const valueCategories: readonly ValueCategory[] = Array.from(grouped, ([name, categoryValues]) => ({
  name,
  values: categoryValues,
}));

const valuesById: ReadonlyMap<string, Value> = new Map(values.map((value) => [value.id, value]));

export function isValueId(id: unknown): id is string {
  return typeof id === 'string' && valuesById.has(id);
}

/** The value with this ID in the library, if there is one. */
export const valueById = (id: string): Value | undefined => valuesById.get(id);
