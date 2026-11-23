import { formatList } from '../../shared/text';
import { values as library } from '../values/values.data';
import type { ValueNotes } from '../values/values.notes';
import { createSaveBar } from './SaveBar';

/** The Save bar for value notes, naming every value with unsaved notes in library order. */
export function createNotesSaveBar(notes: ValueNotes, saveToAccount?: () => Promise<boolean>) {
  return createSaveBar({
    className: 'notes-save',
    unsavedText() {
      const unsaved = notes.unsavedIds();
      const names = library.filter((value) => unsaved.has(value.id)).map((value) => value.name);
      return names.length === 0 ? '' : `Unsaved changes to ${formatList(names)}.`;
    },
    save: notes.save,
    isPersistenceAvailable: notes.isPersistenceAvailable,
    subject: 'notes',
    saveToAccount,
  });
}
