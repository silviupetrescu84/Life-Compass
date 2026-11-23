import { createTextArea } from '../../shared/components/TextArea';
import type { CheckIns } from '../check-ins/check-ins';
import { createCompassChart, formatAverage } from '../compass/CompassChart';
import { createSaveBar } from '../compass/SaveBar';
import { values as library } from '../values/values.data';
import { MAX_NOTE_LENGTH } from '../values/values.notes';
import type { Value } from '../values/values.types';
import { CONFLICT_FIELDS, pairKey, type ConflictField, type Conflicts } from './conflicts';

const QUESTIONS: Record<ConflictField, string> = {
  difficult: 'When/where do these values feel difficult to balance?',
  honor: 'How can you honor both?',
};
/** How many values are compared at a time. */
const PAIR = 2;

/** A pair's values by name, in the order of the library, such as "Love and Trust". */
const pairName = (pair: string) =>
  library
    .filter(({ id }) => pair.split('+').includes(id))
    .map(({ name }) => name)
    .join(' and ');

export interface ConflictScreenOptions {
  /** Returns to My values. */
  readonly onBack: () => void;
  /** Saves to the signed-in account; without it, answers are kept on this device. */
  readonly saveToAccount?: () => Promise<boolean>;
}

// Two values that pull against each other: choose them on the compass, then write when they are hard to
// balance and how to honor both. What is written is kept for that pair, and comes back when it is chosen again.
export function createConflictScreen(
  conflicts: Conflicts,
  checkIns: CheckIns,
  { onBack, saveToAccount }: ConflictScreenOptions,
) {
  const element = document.createElement('section');
  element.className = 'conflict-screen';
  element.hidden = true;
  element.innerHTML = `
    <button type="button" class="text-button conflict-back">Back to My values</button>
    <div class="introduction compass-introduction">
      <p class="eyebrow">VALUES CONFLICT</p>
      <h1 tabindex="-1">Values conflict</h1>
      <p class="introduction__description">Sometimes two values pull in different directions. Choose two to think about how you can honor both.</p>
    </div>
    <p id="conflict-instructions" class="compass-instructions">Choose the names of two values on your compass.</p>
    <p class="conflict-status" role="status"></p>
    <section class="conflict-form" aria-labelledby="conflict-title" hidden>
      <h2 id="conflict-title"></h2>
    </section>
  `;
  const status = element.querySelector<HTMLElement>('.conflict-status')!;
  const form = element.querySelector<HTMLElement>('.conflict-form')!;
  const title = form.querySelector('h2')!;
  /** The chosen values' IDs, at most two. */
  let selected: string[] = [];
  const pair = () => pairKey(selected[0]!, selected[1]!);
  /** The pair whose answers were shown last, in either order; null before any this visit. */
  let shownPair: string | null = null;

  const chart = createCompassChart({
    label: 'Your values compass',
    describedBy: 'conflict-instructions',
    ratingOf: (id) => checkIns.average(id, 'general'),
    formatRating: formatAverage,
    names: { action: 'choose to compare', onChoose: toggle, arrowKeysChoose: false },
  });
  element.querySelector('#conflict-instructions')!.after(chart.element);

  const fields = CONFLICT_FIELDS.map((field) => {
    const {
      element: wrapper,
      label,
      input,
    } = createTextArea({
      id: `conflict-${field}`,
      maxLength: MAX_NOTE_LENGTH,
      onInput(text) {
        conflicts.edit(pair(), { ...conflicts.get(pair()), [field]: text });
        saveBar.refresh();
      },
    });
    label.textContent = QUESTIONS[field];
    form.append(wrapper);
    return { field, input };
  });
  const saveBar = createSaveBar({
    className: 'conflict-save',
    unsavedText() {
      const pairs = [...conflicts.unsavedPairs()].map(pairName);
      return pairs.length === 0 ? '' : `Unsaved changes to ${pairs.join('; ')}.`;
    },
    save: conflicts.save,
    isPersistenceAvailable: conflicts.isPersistenceAvailable,
    subject: 'answers',
    saveToAccount,
  });
  form.append(saveBar.element);
  element.querySelector('.conflict-back')!.addEventListener('click', onBack);

  /** Chooses a value, or unchooses it if it was chosen; with two chosen already, it replaces the earlier one. */
  function toggle({ id }: Value): void {
    selected = selected.includes(id) ? selected.filter((chosen) => chosen !== id) : [...selected, id].slice(-PAIR);
    update();
  }

  function update(): void {
    chart.setSelected(selected);
    const missing = PAIR - selected.length;
    status.textContent = missing === 0 ? '' : `Choose ${missing === PAIR ? 'two values' : 'one more value'}.`;
    form.hidden = missing > 0;
    if (missing > 0) return;
    title.textContent = pairName(pair());
    const conflict = conflicts.get(pair());
    for (const { field, input } of fields) input.value = conflict[field];
    // What the Save status says, such as "Saved", is about one pair, so another pair clears it.
    if (pair() !== shownPair) saveBar.refresh();
    shownPair = pair();
  }

  return {
    element,
    disconnect: chart.disconnect,
    /** Shows the compass of these values, with none chosen yet. */
    render(values: readonly Value[]): void {
      selected = [];
      shownPair = null;
      chart.render(values);
      update();
    },
  };
}
