import { createNotesSaveBar } from '../compass/NotesSaveBar';
import { createValuePanel } from '../compass/ValuePanel';
import { CONNECTION_LABELS, connectedValues } from '../connections/connections';
import type { DoneActions } from '../values/done-actions';
import type { ValueNotes } from '../values/values.notes';
import type { Value } from '../values/values.types';

export interface CompareScreenOptions {
  /** Returns to choosing values. */
  readonly onBack: () => void;
  /** Saves to the signed-in account; without it, notes and actions are kept on this device. */
  readonly saveToAccount?: () => Promise<boolean>;
}

/** How two values connect in the library, or that they do not. */
function connectionBetween(first: Value, second: Value): string {
  const connection = connectedValues(first).find(({ value }) => value.id === second.id);
  if (!connection) return `${first.name} and ${second.name} are not directly connected.`;
  return `${CONNECTION_LABELS[connection.type]}: ${connection.explanation}`;
}

// Two values side by side, each with what the screen of a single value shows: its category, description,
// actions for today, and notes, principles, and answers, which one Save keeps for both.
export function createCompareScreen(
  notes: ValueNotes,
  doneActions: DoneActions,
  { onBack, saveToAccount }: CompareScreenOptions,
) {
  const element = document.createElement('section');
  element.className = 'compare-screen';
  element.hidden = true;
  element.innerHTML = `
    <button type="button" class="text-button compare-back">Back to choosing values</button>
    <div class="introduction compass-introduction">
      <p class="eyebrow">COMPARE VALUES</p>
      <h1 tabindex="-1"></h1>
      <p class="introduction__description compare-connection"></p>
    </div>
    <div class="compare-columns"></div>
  `;
  const heading = element.querySelector('h1')!;
  const connection = element.querySelector('.compare-connection')!;
  const saveBar = createNotesSaveBar(notes, saveToAccount);
  function createColumn(index: number) {
    const column = document.createElement('section');
    column.className = 'compare-column';
    column.setAttribute('aria-labelledby', `compare-${index}-title`);
    column.innerHTML = `<p class="eyebrow"></p><h2 id="compare-${index}-title"></h2><p class="compare-column__description"></p>`;
    const panel = createValuePanel(notes, doneActions, {
      idPrefix: `compare-${index}-`,
      onNotesEdit: () => saveBar.refresh(),
      onActionsChange: () => void saveToAccount?.(),
    });
    column.append(panel.element);
    return {
      element: column,
      show(value: Value): void {
        column.querySelector('.eyebrow')!.textContent = value.category;
        column.querySelector('h2')!.textContent = value.name;
        column.querySelector('.compare-column__description')!.textContent = value.description;
        panel.show(value);
      },
    };
  }
  const [left, right] = [createColumn(0), createColumn(1)] as const;
  element.querySelector('.compare-columns')!.append(left.element, right.element);
  element.append(saveBar.element);
  element.querySelector('.compare-back')!.addEventListener('click', onBack);

  return {
    element,
    /** Shows the two values side by side, the first on the left. */
    show(first: Value, second: Value): void {
      heading.textContent = `${first.name} and ${second.name}`;
      connection.textContent = connectionBetween(first, second);
      left.show(first);
      right.show(second);
      saveBar.refresh();
    },
  };
}
