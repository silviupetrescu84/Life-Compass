import { expect, test } from 'vitest';
import library from '../../life_compass_intrinsic_values.json' with { type: 'json' };
import {
  CONNECTION_LABELS,
  CONNECTION_QUESTIONS,
  connectedValues,
  MAP_CENTRE,
  ringPosition,
} from '../../src/features/connections/connections';
import { CONNECTION_TYPES, connectionMeanings, values } from '../../src/features/values/values.data';
import { value } from '../support/compass';

test('every connection in the library is kept, and is listed on both of its values alike', () => {
  const connections = values.flatMap((from) =>
    from.connections.map((connection) => ({ from: from.id, ...connection })),
  );
  expect(connections.length, 'none dropped as an unknown kind').toBe(
    library.values.reduce((count, item) => count + item.connections.length, 0),
  );
  for (const { from, valueId, type, explanation } of connections) {
    expect(valueId, `${from} is not connected to itself`).not.toBe(from);
    expect(
      value(valueId).connections.filter((back) => back.valueId === from),
      `${valueId} lists ${from} once, the same way`,
    ).toStrictEqual([{ valueId: from, type, explanation }]);
  }
  expect(Object.keys(connectionMeanings)).toStrictEqual([...CONNECTION_TYPES]);
});

test('connected values are grouped by kind: reinforcing first, then complementing, then in tension', () => {
  expect(connectedValues(value('honesty')).map((item) => [item.value.name, item.type])).toStrictEqual([
    ['Trust', 'reinforces'],
    ['Integrity', 'reinforces'],
    ['Sincerity', 'reinforces'],
    ['Accountability', 'reinforces'],
    ['Civility', 'complements'],
    ['Kindness', 'tension'],
    ['Peace', 'tension'],
  ]);
  const kindness = connectedValues(value('honesty')).at(-2);
  expect(kindness?.explanation).toBe(
    "Telling a difficult truth may require balancing candor with care for someone's feelings.",
  );
});

test('connections to values outside the library are left out', () => {
  const love = value('love');
  const withUnknown = {
    ...love,
    connections: [{ valueId: 'no-such-value', type: 'tension' as const, explanation: 'Unknown' }, ...love.connections],
  };
  expect(connectedValues(withUnknown)).toStrictEqual(connectedValues(love));
});

test('connected values are spaced evenly on a ring, from the top clockwise, with question marks half-way', () => {
  expect([0, 1, 2, 3].map((index) => ringPosition(index, 4))).toStrictEqual([
    { node: { x: 50, y: 10 }, question: { x: 50, y: 30 } },
    { node: { x: 88, y: 50 }, question: { x: 69, y: 50 } },
    { node: { x: 50, y: 90 }, question: { x: 50, y: 70 } },
    { node: { x: 12, y: 50 }, question: { x: 31, y: 50 } },
  ]);
  expect(ringPosition(1, 3).node, 'rounded to hundredths of a percent').toStrictEqual({ x: 82.91, y: 70 });
  expect(MAP_CENTRE).toBe(50);
});

test('each kind has a name for the legend and a question for its lines', () => {
  expect(CONNECTION_TYPES.map((type) => CONNECTION_LABELS[type])).toStrictEqual([
    'Reinforces',
    'Complements',
    'Potential tension',
  ]);
  expect(CONNECTION_TYPES.map((type) => CONNECTION_QUESTIONS[type]('Honesty', 'Trust'))).toStrictEqual([
    'How Honesty and Trust reinforce each other',
    'How Honesty and Trust complement each other',
    'How Honesty and Trust can be in tension',
  ]);
});
