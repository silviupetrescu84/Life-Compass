import { svgElement } from '../../shared/components/svg';
import { CONNECTION_TYPES, connectionMeanings, connectionsNote } from '../values/values.data';
import type { ConnectionType, Value } from '../values/values.types';
import {
  CONNECTION_LABELS,
  CONNECTION_QUESTIONS,
  connectedValues,
  MAP_CENTRE,
  ringPosition,
  type ConnectedValue,
  type RingPosition,
} from './connections';

export interface ConnectionsScreenOptions {
  /** Leaves the screen, back to where it was opened from. */
  readonly onBack: () => void;
}

/** A question mark on a line with its explanation, and the element holding both. */
interface Explanation {
  readonly why: HTMLElement;
  readonly question: HTMLButtonElement;
  readonly answer: HTMLElement;
}

const percent = (share: number) => `${share}%`;

/** A short line drawn in the style of a kind of connection, as the legend shows it. */
function lineSample(type: ConnectionType): SVGSVGElement {
  const sample = svgElement('svg', { class: `connection-sample connection--${type}`, viewBox: '0 0 36 8' });
  sample.setAttribute('aria-hidden', 'true');
  sample.append(svgElement('line', { x1: 2, y1: 4, x2: 34, y2: 4 }));
  return sample;
}

// One value in the centre with the values it connects to around it, each joined by a line in the colour of
// its kind of connection. A question mark on each line explains the connection; choosing a connected value
// puts it in the centre. Values without a connection to the centre are not shown.
export function createConnectionsScreen({ onBack }: ConnectionsScreenOptions) {
  const element = document.createElement('section');
  element.className = 'connections-screen';
  element.hidden = true;
  element.innerHTML = `
    <button type="button" class="text-button connections-back"></button>
    <div class="introduction compass-introduction">
      <p class="eyebrow">EXPLORE A VALUE</p>
      <h1 tabindex="-1"></h1>
      <p class="introduction__description"></p>
    </div>
    <div class="connections-map">
      <svg class="connections-lines" aria-hidden="true"></svg>
      <p class="connections-centre" aria-hidden="true"></p>
      <ul class="connections-list"></ul>
    </div>
    <p class="compass-instructions connections-instructions">Choose a connected value to explore its connections. Choose a question mark to read how two values connect.</p>
    <ul class="connections-legend" aria-label="Kinds of connection"></ul>
    <p class="connections-note"></p>
  `;
  const back = element.querySelector<HTMLButtonElement>('.connections-back')!;
  const heading = element.querySelector('h1')!;
  const description = element.querySelector('.introduction__description')!;
  const lines = element.querySelector<SVGSVGElement>('.connections-lines')!;
  const centre = element.querySelector('.connections-centre')!;
  const list = element.querySelector<HTMLUListElement>('.connections-list')!;
  element.querySelector('.connections-note')!.textContent = connectionsNote;
  element.querySelector('.connections-legend')!.append(
    ...CONNECTION_TYPES.map((type) => {
      const item = document.createElement('li');
      item.className = 'connections-legend__item';
      const name = document.createElement('strong');
      name.textContent = CONNECTION_LABELS[type];
      const meaning = document.createElement('span');
      meaning.textContent = connectionMeanings[type];
      item.append(lineSample(type), name, meaning);
      return item;
    }),
  );
  back.addEventListener('click', onBack);

  /** The explanation shown, if any. */
  let open: Explanation | null = null;

  function setOpen(explanation: Explanation, isOpen: boolean): void {
    explanation.question.setAttribute('aria-expanded', String(isOpen));
    explanation.answer.hidden = !isOpen;
    explanation.why.classList.toggle('is-open', isOpen);
  }

  function close(): void {
    if (open) setOpen(open, false);
    open = null;
  }

  /** Shows an explanation in place of any other, or closes it if it is the one shown. */
  function toggle(explanation: Explanation): void {
    const opening = open?.why !== explanation.why;
    close();
    if (!opening) return;
    setOpen(explanation, true);
    open = explanation;
  }

  // An explanation closes when anything outside it is clicked, or with Escape, which returns to its question mark.
  element.addEventListener('click', (event) => {
    if (open && event.target instanceof Node && !open.why.contains(event.target)) close();
  });
  element.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !open) return;
    const { question } = open;
    close();
    question.focus();
  });

  function connection(
    centreValue: Value,
    { value, type, explanation }: ConnectedValue,
    { node, question }: RingPosition,
  ): HTMLLIElement {
    const item = document.createElement('li');
    item.className = `connection connection--${type}`;
    item.style.setProperty('--node-x', percent(node.x));
    item.style.setProperty('--node-y', percent(node.y));
    item.style.setProperty('--question-x', percent(question.x));
    item.style.setProperty('--question-y', percent(question.y));

    const name = document.createElement('button');
    name.type = 'button';
    name.className = 'connection-node';
    name.textContent = value.name;
    // The kind of connection is shown by colour and line style, so it is also read out with the name.
    name.setAttribute('aria-label', `${value.name}, ${CONNECTION_LABELS[type].toLowerCase()}`);
    name.addEventListener('click', () => {
      show(value);
      heading.focus();
    });

    const why = document.createElement('div');
    // Explanations open away from the centre, so the value in the centre stays in view.
    why.className = question.y < MAP_CENTRE ? 'connection-why connection-why--above' : 'connection-why';
    const ask = document.createElement('button');
    ask.type = 'button';
    ask.className = 'connection-why__button';
    ask.textContent = '?';
    ask.setAttribute('aria-label', CONNECTION_QUESTIONS[type](centreValue.name, value.name));
    ask.setAttribute('aria-expanded', 'false');
    const answer = document.createElement('p');
    answer.id = `connection-why-${value.id}`;
    answer.className = 'connection-why__answer';
    answer.hidden = true;
    const label = document.createElement('strong');
    label.textContent = CONNECTION_LABELS[type];
    answer.append(label, ` ${explanation}`);
    ask.setAttribute('aria-controls', answer.id);
    ask.addEventListener('click', () => toggle({ why, question: ask, answer }));
    why.append(ask, answer);

    item.append(name, why);
    lines.append(
      svgElement('line', {
        class: `connection--${type}`,
        x1: percent(MAP_CENTRE),
        y1: percent(MAP_CENTRE),
        x2: percent(node.x),
        y2: percent(node.y),
      }),
    );
    return item;
  }

  /** Puts `value` in the centre, with the values connected to it around it. */
  function show(value: Value): void {
    close();
    heading.textContent = centre.textContent = value.name;
    description.textContent = value.description;
    list.setAttribute('aria-label', `Values connected to ${value.name}`);
    lines.replaceChildren();
    list.replaceChildren(
      ...connectedValues(value).map((item, index, all) => connection(value, item, ringPosition(index, all.length))),
    );
  }

  return {
    element,
    /** Shows `value` in the centre; `backLabel` names the way back, such as "Back to My values". */
    show(value: Value, backLabel: string): void {
      back.textContent = backLabel;
      show(value);
    },
  };
}
