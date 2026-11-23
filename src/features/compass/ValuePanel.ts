import type { DoneActions } from '../values/done-actions';
import type { ValueNotes } from '../values/values.notes';
import type { Value } from '../values/values.types';
import { createTodayActions } from './TodayActions';
import { createValueNotesForm } from './ValueNotesForm';

export interface ValuePanelOptions {
  /** Starts every element ID in the panel, so several panels, and My values, can share a page. */
  readonly idPrefix: string;
  /** Called after each edit to the notes, which stay unsaved until Save. */
  readonly onNotesEdit: () => void;
  /** Called after each change to what was done today, which is saved at once. */
  readonly onActionsChange: () => void;
}

// One value's actions for today, with what was done, and its notes: definition, reflection, principles, and
// answers to its reflection questions. It shows any value, chosen or not.
export function createValuePanel(
  notes: ValueNotes,
  doneActions: DoneActions,
  { idPrefix, onNotesEdit, onActionsChange }: ValuePanelOptions,
) {
  const element = document.createElement('section');
  element.className = 'compass-detail value-panel';
  const todayActions = createTodayActions(doneActions, onActionsChange, idPrefix);
  const notesForm = createValueNotesForm(notes, onNotesEdit, idPrefix);
  element.append(todayActions.element, notesForm.element);
  return {
    element,
    show(value: Value): void {
      element.setAttribute('aria-label', `Your actions and notes for ${value.name}`);
      todayActions.show(value);
      notesForm.show(value);
    },
  };
}
