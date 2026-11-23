// @vitest-environment happy-dom
import { expect, test } from 'vitest';
import { createConnectionsScreen } from '../../src/features/connections/ConnectionsScreen';
import { connectionMeanings, connectionsNote } from '../../src/features/values/values.data';
import { value } from '../support/compass';
import { $, $$, findByText, press, required, text } from '../support/dom';

/** Shows the connections screen with `id` in the centre, recording each time it is left. */
function mountConnections(id: string) {
  const calls = { back: 0 };
  const screen = createConnectionsScreen({ onBack: () => calls.back++ });
  document.body.replaceChildren(screen.element);
  screen.element.hidden = false;
  screen.show(value(id), 'Back to My values');
  const root = screen.element;
  /** The question mark on the line to a connected value, by that value's name. */
  const question = (name: string) =>
    required(
      $$<HTMLButtonElement>(root, '.connection-why__button').find((button) =>
        button.getAttribute('aria-label')?.includes(` and ${name} `),
      ),
      `question mark to ${name}`,
    );
  const answerOf = (button: HTMLButtonElement) => $(root, `#${button.getAttribute('aria-controls')}`);
  return {
    root,
    calls,
    question,
    answerOf,
    /** The connected values shown, by name. */
    shown: () => $$(root, '.connection-node').map((node) => node.textContent),
    node: (name: string) => findByText<HTMLButtonElement>(root, '.connection-node', name),
    /** The names of the connected values whose explanation is open. */
    open: () =>
      $$(root, '.connection-why__button[aria-expanded="true"]').map((button) => button.getAttribute('aria-label')),
  };
}

test('the value is in the centre with only the values connected to it, and a legend of the kinds', () => {
  const { root, shown, node, question } = mountConnections('honesty');
  expect(text(root, 'h1')).toBe('Honesty');
  expect(text(root, '.connections-centre')).toBe('Honesty');
  expect(text(root, '.introduction__description')).toBe(value('honesty').description);
  expect(text(root, '.connections-back')).toBe('Back to My values');
  expect(shown()).toStrictEqual(['Trust', 'Integrity', 'Sincerity', 'Accountability', 'Civility', 'Kindness', 'Peace']);
  expect($(root, '.connections-list').getAttribute('aria-label')).toBe('Values connected to Honesty');
  expect(
    $$(root, '.connections-legend__item').map((item) => [text(item, 'strong'), text(item, 'span')]),
    'the legend names each kind, not the lines',
  ).toStrictEqual([
    ['Reinforces', connectionMeanings.reinforces],
    ['Complements', connectionMeanings.complements],
    ['Potential tension', connectionMeanings.tension],
  ]);
  expect(text(root, '.connections-note')).toBe(connectionsNote);

  expect(node('Kindness').getAttribute('aria-label'), 'the kind is read out, not only coloured').toBe(
    'Kindness, potential tension',
  );
  expect(node('Civility').closest('li')?.className).toBe('connection connection--complements');
  expect(question('Peace').getAttribute('aria-label')).toBe('How Honesty and Peace can be in tension');
  expect(question('Trust').getAttribute('aria-label')).toBe('How Honesty and Trust reinforce each other');
});

test('each connected value sits on the ring with a line in the colour of its kind', () => {
  const { root, node } = mountConnections('honesty');
  const trust = required(node('Trust').closest('li'), 'Trust');
  expect(
    ['--node-x', '--node-y', '--question-x', '--question-y'].map((name) => trust.style.getPropertyValue(name)),
  ).toStrictEqual(['50%', '10%', '50%', '30%']);
  const lines = $$(root, '.connections-lines line');
  expect(lines.map((line) => line.getAttribute('class'))).toStrictEqual([
    ...Array<string>(4).fill('connection--reinforces'),
    'connection--complements',
    'connection--tension',
    'connection--tension',
  ]);
  expect(['x1', 'y1', 'x2', 'y2'].map((name) => lines[0]?.getAttribute(name))).toStrictEqual([
    '50%',
    '50%',
    '50%',
    '10%',
  ]);
  expect(
    $$(root, '.connection-why').map((why) => why.classList.contains('connection-why--above')),
    'explanations open away from the centre',
  ).toStrictEqual([true, true, false, false, false, false, true]);
});

test('a question mark opens its explanation in place, one at a time', () => {
  const { root, question, answerOf, open } = mountConnections('honesty');
  const kindness = question('Kindness');
  const answer = answerOf(kindness);
  expect(answer.hidden).toBe(true);

  kindness.click();
  expect(open()).toStrictEqual(['How Honesty and Kindness can be in tension']);
  expect(answer.hidden).toBe(false);
  expect(answer.textContent).toBe(`Potential tension ${value('honesty').connections[5]?.explanation}`);
  expect(kindness.parentElement?.classList.contains('is-open'), 'drawn above the other lines').toBe(true);

  answer.click();
  expect(open(), 'reading the explanation keeps it open').toHaveLength(1);
  question('Trust').click();
  expect(open(), 'another question mark replaces it').toStrictEqual(['How Honesty and Trust reinforce each other']);
  expect(answer.hidden).toBe(true);
  question('Trust').click();
  expect(open(), 'the same question mark closes it').toStrictEqual([]);

  question('Peace').click();
  $(root, 'h1').click();
  expect(open(), 'a click elsewhere closes it').toStrictEqual([]);
  $(root, 'h1').click();
  expect(open()).toStrictEqual([]);
});

test('Escape closes the explanation and returns to its question mark', () => {
  const { root, question, open } = mountConnections('honesty');
  press(root, 'Escape');
  question('Civility').click();
  press(root, 'Tab');
  expect(open(), 'other keys leave it open').toHaveLength(1);
  press(root, 'Escape');
  expect(open()).toStrictEqual([]);
  expect(document.activeElement).toBe(question('Civility'));
});

test('choosing a connected value puts it in the centre, with its own connections', () => {
  const { root, node, question, shown, open } = mountConnections('honesty');
  question('Trust').click();
  node('Trust').click();
  expect(text(root, 'h1')).toBe('Trust');
  expect(document.activeElement, 'the new centre is announced').toBe($(root, 'h1'));
  expect(shown(), 'Honesty is among them, so the way back is one step').toContain('Honesty');
  expect(shown()).toHaveLength(value('trust').connections.length);
  expect($$(root, '.connections-lines line')).toHaveLength(value('trust').connections.length);
  expect(open(), 'no explanation is left open').toStrictEqual([]);
  expect(question('Honesty').getAttribute('aria-label')).toBe('How Trust and Honesty reinforce each other');
});

test('Back leaves the screen', () => {
  const { root, calls } = mountConnections('love');
  $(root, '.connections-back').click();
  expect(calls.back).toBe(1);
});
