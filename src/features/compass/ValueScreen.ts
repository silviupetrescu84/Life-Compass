import type { DoneActions } from '../values/done-actions';
import type { ValueNotes } from '../values/values.notes';
import type { Value } from '../values/values.types';
import { createNotesSaveBar } from './NotesSaveBar';
import { createValuePanel } from './ValuePanel';

/** Element IDs on this screen start with this, as My values shows the same parts. */
const ID_PREFIX = 'value-screen-';

export interface ValueScreenOptions {
  /** Returns to choosing values. */
  readonly onBack: () => void;
  /** Shows how the value connects with other values. */
  readonly onConnections: (value: Value) => void;
  /** Saves to the signed-in account; without it, notes and actions are kept on this device. */
  readonly saveToAccount?: () => Promise<boolean>;
}

// Everything about one value, whether it is chosen or not: its description, actions for today with what was
// done, and the notes, principles, and answers to its reflection questions, as My values has for chosen values.
export function createValueScreen(
  notes: ValueNotes,
  doneActions: DoneActions,
  { onBack, onConnections, saveToAccount }: ValueScreenOptions,
) {
  const element = document.createElement('section');
  element.className = 'value-screen';
  element.hidden = true;
  element.innerHTML = `
    <button type="button" class="text-button value-screen-back">Back to choosing values</button>
    <div class="introduction compass-introduction">
      <p class="eyebrow"></p>
      <h1 tabindex="-1"></h1>
      <p class="introduction__description"></p>
      <div class="value-screen__connections"></div>
    </div>
  `;
  const category = element.querySelector('.eyebrow')!;
  const heading = element.querySelector('h1')!;
  const description = element.querySelector('.introduction__description')!;
  const connections = element.querySelector('.value-screen__connections')!;
  const saveBar = createNotesSaveBar(notes, saveToAccount);
  const panel = createValuePanel(notes, doneActions, {
    idPrefix: ID_PREFIX,
    onNotesEdit: () => saveBar.refresh(),
    onActionsChange: () => void saveToAccount?.(),
  });
  element.append(panel.element, saveBar.element);
  element.querySelector('.value-screen-back')!.addEventListener('click', onBack);

  return {
    element,
    /** Shows `value`, with its notes as last edited, saved or not. */
    show(value: Value): void {
      category.textContent = value.category;
      heading.textContent = value.name;
      description.textContent = value.description;
      const explore = document.createElement('button');
      explore.type = 'button';
      explore.className = 'secondary-button';
      explore.textContent = 'Explore connections';
      explore.addEventListener('click', () => onConnections(value));
      connections.replaceChildren(explore);
      panel.show(value);
      saveBar.refresh();
    },
  };
}
