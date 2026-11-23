import { createMainContent } from '../../shared/components/MainContent';
import { displayName, type Friend } from '../../shared/friends';
import { formatList } from '../../shared/text';
import { createAreaTabs } from '../check-ins/AreaTabs';
import { AREA_LABELS, AREAS, type Area } from '../check-ins/check-ins';
import { createCompassChart, formatAverage } from '../compass/CompassChart';
import { valueById } from '../values/values.data';
import { DEFAULT_NOTE, type ValueNote } from '../values/values.notes';
import type { Value } from '../values/values.types';

export interface FriendCompareOptions {
  readonly friend: Friend;
  /** The values on the signed-in person's compass. */
  readonly ownValues: readonly Value[];
  /** The signed-in person's average rating of a value in an area, as My values shows it. */
  readonly ownAverage: (id: string, area: Area) => number | undefined;
  /** What the signed-in person wrote about a value, as My values shows it. */
  readonly ownNote: (id: string) => ValueNote;
  readonly onBack: () => void;
}

const formatMaybe = (average: number | undefined): string =>
  average === undefined ? 'Not rated yet' : formatAverage(average);

/** What someone wrote, or a note that they have written nothing there yet. */
function written(text: string): HTMLElement {
  const paragraph = document.createElement('p');
  paragraph.className = text ? 'note-side__text' : 'note-side__text is-empty';
  paragraph.textContent = text || 'Nothing written yet.';
  return paragraph;
}

/** Someone's principles as a list, or a note that they have none yet. */
function principleList(principles: readonly string[]): HTMLElement {
  if (principles.length === 0) return written('');
  const list = document.createElement('ul');
  list.className = 'note-side__principles';
  list.append(
    ...principles.map((principle) => {
      const item = document.createElement('li');
      item.textContent = principle;
      return item;
    }),
  );
  return list;
}

/** One part of two people's notes, such as their definitions, side by side under its title. */
function notePair(title: string, sides: readonly (readonly [who: string, content: HTMLElement])[]): HTMLElement {
  const section = document.createElement('section');
  section.className = 'note-pair';
  const heading = document.createElement('h4');
  heading.textContent = title;
  const columns = document.createElement('div');
  columns.className = 'note-pair__sides';
  columns.append(
    ...sides.map(([who, content]) => {
      const side = document.createElement('div');
      side.className = 'note-side';
      const label = document.createElement('p');
      label.className = 'note-side__who';
      label.textContent = who;
      side.append(label, content);
      return side;
    }),
  );
  section.append(heading, columns);
  return section;
}

// Two compasses side by side, one's own and a friend's, each as My values draws it: the average of every
// check-in in the area of life chosen, which switches both. A value both hold can be chosen on either
// compass, to compare how each lives it in every area, and what each wrote about it.
export function createFriendCompareScreen({ friend, ownValues, ownAverage, ownNote, onBack }: FriendCompareOptions) {
  const name = displayName(friend);
  const screen = createMainContent('main-content--compass', 'friend-compare-screen');
  screen.innerHTML = `
    <section class="friend-compare" aria-labelledby="friend-compare-title">
      <button type="button" class="text-button friend-compare-back">Back to friends</button>
      <div class="introduction compass-introduction">
        <p class="eyebrow">COMPARE VALUES</p>
        <h1 id="friend-compare-title" tabindex="-1"></h1>
        <p id="friend-compare-instructions" class="introduction__description">Each rating is the average of the check-ins in the area of life shown. Choose a value you share to compare how you each live it and what you each wrote about it.</p>
      </div>
      <div class="friend-compare__panel">
        <div class="friend-compare__compasses">
          <section class="friend-compare__side" aria-labelledby="friend-compare-own"><h2 id="friend-compare-own">You</h2><p class="friend-compare__empty">You have not chosen your values yet.</p></section>
          <section class="friend-compare__side" aria-labelledby="friend-compare-friend"><h2 id="friend-compare-friend"></h2><p class="friend-compare__empty"></p></section>
        </div>
      </div>
      <p class="friend-compare__shared" role="status"></p>
      <section class="friend-compare__detail" aria-labelledby="friend-compare-value" hidden>
        <h2 id="friend-compare-value"></h2>
        <p class="friend-compare__description"></p>
        <table>
          <thead><tr><th scope="col">Area of life</th><th scope="col">You</th><th scope="col"></th></tr></thead>
          <tbody></tbody>
        </table>
        <div class="friend-compare__notes">
          <h3>In your own words</h3>
        </div>
      </section>
    </section>
  `;
  screen.querySelector('h1')!.textContent = `You and ${name}`;
  screen.querySelector('#friend-compare-friend')!.textContent = name;
  const ownSide = screen.querySelector<HTMLElement>('[aria-labelledby="friend-compare-own"]')!;
  const friendSide = screen.querySelector<HTMLElement>('[aria-labelledby="friend-compare-friend"]')!;
  friendSide.querySelector('.friend-compare__empty')!.textContent = `${name} has not chosen their values yet.`;
  const detail = screen.querySelector<HTMLElement>('.friend-compare__detail')!;
  detail.querySelector('thead th:last-child')!.textContent = name;
  screen.querySelector('.friend-compare-back')!.addEventListener('click', onBack);

  const friendValues = friend.valueIds.flatMap((id) => valueById(id) ?? []);
  const shared = ownValues.filter((value) => friend.valueIds.includes(value.id));
  const sharedIds = new Set(shared.map((value) => value.id));
  let area: Area = 'general';
  let chosen: Value | null = null;

  const names = {
    action: 'compare how you each live it',
    onChoose: choose,
    arrowKeysChoose: false,
    canChoose: (value: Value) => sharedIds.has(value.id),
  };
  const charts = [
    { side: ownSide, values: ownValues, label: 'Your values compass', ratingOf: (id: string) => ownAverage(id, area) },
    {
      side: friendSide,
      values: friendValues,
      label: `${name}’s values compass`,
      ratingOf: (id: string) => friend.averages[area][id],
    },
  ].map(({ side, values, label, ratingOf }) => {
    const chart = createCompassChart({
      label,
      describedBy: 'friend-compare-instructions',
      ratingOf,
      formatRating: formatAverage,
      names,
    });
    side.querySelector<HTMLElement>('.friend-compare__empty')!.hidden = values.length > 0;
    if (values.length > 0) side.append(chart.element);
    return { chart, values };
  });
  const panel = screen.querySelector<HTMLElement>('.friend-compare__panel')!;
  createAreaTabs({
    idPrefix: 'friend-compare-area',
    panel,
    onSelect(shown) {
      area = shown;
      for (const { chart } of charts) chart.refresh();
      showDetail();
    },
  });

  const summary = screen.querySelector<HTMLElement>('.friend-compare__shared')!;
  summary.textContent =
    shared.length > 0
      ? `You share ${formatList(shared.map((value) => value.name))}.`
      : 'You do not share any values yet.';
  summary.hidden = ownValues.length === 0 || friendValues.length === 0;

  /** Chooses a shared value on both compasses, or lets it go if it was chosen. */
  function choose(value: Value): void {
    chosen = chosen?.id === value.id ? null : value;
    for (const { chart } of charts) chart.setSelected(chosen ? [chosen.id] : []);
    showDetail();
  }

  /** What both wrote about a value: its meaning, a reflection, principles, and each question either answered. */
  function showNotes(value: Value): void {
    const mine = ownNote(value.id);
    const theirs = friend.notes[value.id] ?? DEFAULT_NOTE;
    const pair = (title: string, content: (note: ValueNote) => HTMLElement) =>
      notePair(title, [
        ['You', content(mine)],
        [name, content(theirs)],
      ]);
    const answered = value.reflectionQuestions.filter(({ id }) => mine.answers[id] || theirs.answers[id]);
    const notes = detail.querySelector('.friend-compare__notes')!;
    notes.replaceChildren(
      notes.querySelector('h3')!,
      pair(`What ${value.name} means`, (note) => written(note.definition)),
      pair('Reflection', (note) => written(note.reflection)),
      pair('Principles', (note) => principleList(note.principles)),
      ...answered.map(({ id, text }) => pair(text, (note) => written(note.answers[id] ?? ''))),
    );
  }

  /** Both averages of the chosen value in every area, the area shown marked, and what both wrote about it. */
  function showDetail(): void {
    detail.hidden = chosen === null;
    if (!chosen) return;
    const { id } = chosen;
    detail.querySelector('h2')!.textContent = chosen.name;
    detail.querySelector('.friend-compare__description')!.textContent = chosen.description;
    detail.querySelector('tbody')!.replaceChildren(
      ...AREAS.map((option) => {
        const row = document.createElement('tr');
        if (option === area) row.setAttribute('aria-current', 'true');
        const heading = document.createElement('th');
        heading.scope = 'row';
        heading.textContent = AREA_LABELS[option];
        const cells = [ownAverage(id, option), friend.averages[option][id]].map((average) => {
          const cell = document.createElement('td');
          cell.textContent = formatMaybe(average);
          return cell;
        });
        row.append(heading, ...cells);
        return row;
      }),
    );
    showNotes(chosen);
  }

  for (const { chart, values } of charts) chart.render(values);
  return {
    element: screen,
    /** Stops watching the compasses' size, once the screen is left. */
    disconnect: (): void => {
      for (const { chart } of charts) chart.disconnect();
    },
  };
}
