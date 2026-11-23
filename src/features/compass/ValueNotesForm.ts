import { MAX_NOTE_LENGTH, NOTE_FIELDS, type NoteField, type ValueNote, type ValueNotes } from '../values/values.notes';
import { createTextArea } from '../../shared/components/TextArea';
import { createPrincipleList } from './PrincipleList';
import { createReflectionQuestions } from './ReflectionQuestions';
import type { Value } from '../values/values.types';

const FIELD_COPY: Record<NoteField, { label: (name: string) => string; hint: string }> = {
  definition: {
    label: (name) => `What ${name} means to me`,
    hint: 'A sentence or two is enough. There are no wrong answers.',
  },
  reflection: {
    label: () => 'My reflection',
    hint: 'How does this value show up in your life today? Where would you like it to guide you?',
  },
};

// Edits one value's definition, reflection, principles, and answers to its reflection questions. Every
// change is kept as an unsaved edit in the notes store, so switching values never loses what was entered;
// the Save bar saves them. Ratings are set on the compass graph. Element IDs start with idPrefix, so another
// copy on the page can keep them unique.
export function createValueNotesForm(notes: ValueNotes, onEdit: () => void, idPrefix = '') {
  const element = document.createElement('div');
  element.className = 'value-notes';
  element.hidden = true;
  let activeId: string | null = null;

  const heading = document.createElement('h3');
  heading.textContent = 'In your own words';
  element.append(heading);

  const fields = NOTE_FIELDS.map((field) => {
    const {
      element: wrapper,
      label,
      input,
    } = createTextArea({
      id: `${idPrefix}value-note-${field}`,
      hint: FIELD_COPY[field].hint,
      maxLength: MAX_NOTE_LENGTH,
      onInput: (text) => recordEdit({ [field]: text }),
    });
    element.append(wrapper);
    return { field, label, input };
  });

  function recordEdit(changes: Partial<ValueNote>): void {
    if (activeId === null) return;
    notes.edit(activeId, { ...notes.get(activeId), ...changes });
    onEdit();
  }

  const principleList = createPrincipleList((principles) => recordEdit({ principles }), idPrefix);
  const questions = createReflectionQuestions((answers) => recordEdit({ answers }), idPrefix);
  element.append(principleList.element, questions.element);

  return {
    element,
    show(value: Value | null): void {
      activeId = value?.id ?? null;
      element.hidden = value === null;
      if (value === null) return;
      const note = notes.get(value.id);
      for (const { field, label, input } of fields) {
        label.textContent = FIELD_COPY[field].label(value.name);
        input.value = note[field];
      }
      principleList.show(note.principles, value.name);
      questions.show(value.reflectionQuestions, note.answers);
    },
  };
}
