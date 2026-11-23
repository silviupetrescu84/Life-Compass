import { createEntryStore } from '../../shared/entry-store.ts';
import { browserStorage } from '../../shared/storage.ts';
import { NOTES_STORAGE_KEY } from '../../shared/compass-data.ts';
import { isValueId, valueById } from './values.data.ts';

export { NOTES_STORAGE_KEY };
// Generous for personal writing while keeping every note well within localStorage quotas.
export const MAX_NOTE_LENGTH = 5000;
export const NOTE_FIELDS = ['definition', 'reflection'] as const;
/** Each value can have up to this many principles: guides someone follows to live it. */
export const MAX_PRINCIPLES = 10;
export const MAX_PRINCIPLE_LENGTH = 200;
export type NoteField = (typeof NOTE_FIELDS)[number];
/** Answers to a value's reflection questions, keyed by question ID; unanswered questions are left out. */
export type ReflectionAnswers = Readonly<Record<string, string>>;
export type ValueNote = Readonly<
  Record<NoteField, string> & { principles: readonly string[]; answers: ReflectionAnswers }
>;

/** A value nobody has written about yet. Notes equal to this are not stored. */
export const DEFAULT_NOTE: ValueNote = Object.freeze({
  definition: '',
  reflection: '',
  principles: Object.freeze([]),
  answers: Object.freeze({}),
});

function sameAnswers(a: ReflectionAnswers, b: ReflectionAnswers): boolean {
  const questions = Object.keys(a);
  return questions.length === Object.keys(b).length && questions.every((id) => a[id] === b[id]);
}

function sameNote(a: ValueNote, b: ValueNote): boolean {
  return (
    NOTE_FIELDS.every((field) => a[field] === b[field]) &&
    a.principles.length === b.principles.length &&
    a.principles.every((principle, index) => principle === b.principles[index]) &&
    sameAnswers(a.answers, b.answers)
  );
}

/** Keeps the principles that are text, up to the limit, each capped in length. */
function toPrinciples(input: unknown): readonly string[] {
  if (!Array.isArray(input)) return [];
  return input
    .filter((principle): principle is string => typeof principle === 'string')
    .slice(0, MAX_PRINCIPLES)
    .map((principle) => principle.slice(0, MAX_PRINCIPLE_LENGTH));
}

/** Keeps the answers to the value's own questions that have text, in the order of the questions, each capped in length. */
function toAnswers(input: unknown, valueId: string): ReflectionAnswers {
  if (typeof input !== 'object' || input === null) return {};
  const given = new Map<string, unknown>(Object.entries(input));
  const questions = valueById(valueId)?.reflectionQuestions ?? [];
  return Object.fromEntries(
    questions.flatMap(({ id }) => {
      const text = given.get(id);
      return typeof text === 'string' && text !== '' ? [[id, text.slice(0, MAX_NOTE_LENGTH)]] : [];
    }),
  );
}

// Turns saved or edited data into a valid note for the value `valueId`: text is capped, invalid parts become
// empty. Notes saved earlier may hold a rating, from before daily check-ins, or small actions, from before
// principles; both are dropped.
export function toNote(input: unknown, valueId: string): ValueNote {
  const entry: Partial<Record<keyof ValueNote, unknown>> = typeof input === 'object' && input !== null ? input : {};
  const note = { ...DEFAULT_NOTE };
  for (const field of NOTE_FIELDS) {
    const text = entry[field];
    if (typeof text === 'string') note[field] = text.slice(0, MAX_NOTE_LENGTH);
  }
  return { ...note, principles: toPrinciples(entry.principles), answers: toAnswers(entry.answers, valueId) };
}

// Notes are keyed by value ID and kept when a value leaves the compass,
// so re-choosing it later brings back what the user wrote.
export function createValueNotes(storage = browserStorage()) {
  const store = createEntryStore(storage, {
    key: NOTES_STORAGE_KEY,
    isId: isValueId,
    toEntry: toNote,
    isEmpty: (note) => sameNote(note, DEFAULT_NOTE),
    same: sameNote,
  });
  return {
    /** The note as the user currently sees it, including unsaved edits. */
    get: (id: string): ValueNote => store.get(id) ?? DEFAULT_NOTE,
    edit: store.edit,
    unsavedIds: store.unsavedIds,
    save: store.save,
    clear: store.clear,
    isPersistenceAvailable: store.isPersistenceAvailable,
  };
}

export type ValueNotes = ReturnType<typeof createValueNotes>;
