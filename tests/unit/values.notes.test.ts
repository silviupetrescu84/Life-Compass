import { expect, test, vi } from 'vitest';
import {
  createValueNotes,
  DEFAULT_NOTE,
  MAX_PRINCIPLE_LENGTH,
  MAX_PRINCIPLES,
  MAX_NOTE_LENGTH,
  NOTES_STORAGE_KEY,
  NOTE_FIELDS,
  toNote,
} from '../../src/features/values/values.notes';
import { isValueId } from '../../src/features/values/values.data';
import type { KeyValueStorage } from '../../src/shared/storage';
import { note } from '../support/fixtures';
import { blockedStorage, memoryStorage, savedNotes } from '../support/storage';

// Storage that also holds data from elsewhere, which notes must never touch.
function sharedStorage() {
  const storage = memoryStorage({ 'unrelated-key': 'keep' });
  return { storage, notes: createValueNotes(storage) };
}

function expectOnlyNotesRemoved(storage: KeyValueStorage): void {
  expect(storage.getItem(NOTES_STORAGE_KEY)).toBe(null);
  expect(storage.getItem('unrelated-key')).toBe('keep');
}

test('definitions and reflections are saved per value and restored after reload', () => {
  const storage = memoryStorage();
  const notes = createValueNotes(storage);
  expect(NOTE_FIELDS).toStrictEqual(['definition', 'reflection']);
  expect(notes.get('love')).toStrictEqual(DEFAULT_NOTE);
  expect(storage.getItem(NOTES_STORAGE_KEY), 'nothing is written until the user saves').toBe(null);

  const love = note({ definition: 'Choosing care, even when it is hard.', reflection: 'Sunday calls.' });
  notes.edit('love', love);
  notes.edit('trust', note({ reflection: 'Keeping small promises' }));
  notes.save();
  expect(savedNotes(storage)).toStrictEqual({ love, trust: note({ reflection: 'Keeping small promises' }) });

  const restored = createValueNotes(storage);
  expect(restored.get('love')).toStrictEqual(love);
  expect(restored.get('trust')).toStrictEqual(note({ reflection: 'Keeping small promises' }));
  expect(restored.isPersistenceAvailable()).toBe(true);
});

test('a note is only stored once something is written, and ratings from before check-ins are dropped', () => {
  const storage = memoryStorage({
    [NOTES_STORAGE_KEY]: JSON.stringify({ love: { rating: 4 }, trust: { definition: 'Reliable', rating: 2 } }),
  });
  const notes = createValueNotes(storage);
  expect(notes.get('love'), 'a rating alone is no longer a note').toStrictEqual(DEFAULT_NOTE);
  expect(notes.get('trust')).toStrictEqual(note({ definition: 'Reliable' }));
  expect(savedNotes(storage), 'normalized when loaded').toStrictEqual({ trust: note({ definition: 'Reliable' }) });

  notes.edit('love', DEFAULT_NOTE);
  expect(notes.unsavedIds().size, 'an empty note changes nothing').toBe(0);
  notes.edit('trust', DEFAULT_NOTE);
  notes.save();
  expect(storage.getItem(NOTES_STORAGE_KEY), 'emptied, nothing is stored').toBe(null);
});

test('principles are saved with the note, up to 10 per value, in order', () => {
  const storage = memoryStorage();
  const notes = createValueNotes(storage);
  const many = Array.from({ length: 12 }, (_, index) => `Principle ${index + 1}`);
  notes.edit('love', note({ principles: many }));
  expect(notes.get('love').principles, 'at most 10 per value').toStrictEqual(many.slice(0, MAX_PRINCIPLES));
  notes.edit('love', note({ principles: ['x'.repeat(MAX_PRINCIPLE_LENGTH + 5)] }));
  expect(notes.get('love').principles[0]?.length).toBe(MAX_PRINCIPLE_LENGTH);

  const principles = ['Listen before advising', 'Keep small promises'];
  notes.edit('love', note({ principles }));
  notes.save();
  expect(savedNotes(storage).love, 'a note with only principles is kept').toStrictEqual(note({ principles }));
  expect(createValueNotes(storage).get('love').principles).toStrictEqual(principles);

  notes.edit('love', note({ principles: [...principles].reverse() }));
  expect(notes.unsavedIds(), 'reordering is a change').toStrictEqual(new Set(['love']));
  notes.edit('love', note({ principles }));
  expect(notes.unsavedIds().size, 'undoing it is not').toBe(0);
  notes.edit('love', note({ principles: [] }));
  notes.save();
  expect(storage.getItem(NOTES_STORAGE_KEY), 'with every principle deleted, nothing is left to store').toBe(null);
});

test('saved principles that are not text, and small actions from before principles, are dropped', () => {
  const storage = memoryStorage({
    [NOTES_STORAGE_KEY]: JSON.stringify({
      love: { principles: 'not a list' },
      trust: { principles: [null, 4, 'Keep promises', { text: 'object' }] },
      kindness: { actions: [{ text: 'Cook for a friend', done: true }] },
    }),
  });
  const notes = createValueNotes(storage);
  expect(notes.get('love').principles).toStrictEqual([]);
  expect(notes.get('trust').principles).toStrictEqual(['Keep promises']);
  expect(notes.get('kindness'), 'small actions are not carried over').toStrictEqual(DEFAULT_NOTE);
  expect(Object.keys(savedNotes(storage))).toStrictEqual(['trust']);
});

test("answers are kept for the value's own questions that have text, in question order, each capped", () => {
  const storage = memoryStorage();
  const notes = createValueNotes(storage);
  const [first, second] = ['love-reflection-01', 'love-reflection-02'];
  notes.edit(
    'love',
    note({
      answers: {
        [second]: 'x'.repeat(MAX_NOTE_LENGTH + 5),
        [first]: 'Cooking for my family',
        'trust-reflection-01': 'Another value’s question',
        'no-such-question': 'Unknown',
      },
    }),
  );
  const answers = notes.get('love').answers;
  expect(Object.keys(answers), "only Love's questions, in their order").toStrictEqual([first, second]);
  expect(answers[second]?.length).toBe(MAX_NOTE_LENGTH);

  notes.edit('love', note({ answers: { [first]: 'Cooking for my family', [second]: '' } }));
  notes.save();
  expect(savedNotes(storage).love, 'a note with only answers is kept; empty answers are not').toStrictEqual(
    note({ answers: { [first]: 'Cooking for my family' } }),
  );
  notes.edit('love', note({ answers: { [first]: 'Cooking for my family', [second]: 'More' } }));
  expect(notes.unsavedIds(), 'a new answer is a change').toStrictEqual(new Set(['love']));
  notes.edit('love', note({ answers: { [second]: 'Cooking for my family' } }));
  expect(notes.unsavedIds(), 'the same text for another question is a change').toStrictEqual(new Set(['love']));
  notes.edit('love', note({ answers: { [first]: 'Cooking for my family' } }));
  expect(notes.unsavedIds().size, 'undoing it is not').toBe(0);
  notes.edit('love', note({ answers: { [first]: '' } }));
  notes.save();
  expect(storage.getItem(NOTES_STORAGE_KEY), 'with every answer cleared, nothing is left to store').toBe(null);
});

test('saved answers that are not text, or not a set of answers, are dropped', () => {
  const storage = memoryStorage({
    [NOTES_STORAGE_KEY]: JSON.stringify({
      love: { answers: { 'love-reflection-01': 7, 'love-reflection-02': 'Kept' } },
      trust: { answers: 'not answers' },
      kindness: { answers: null },
    }),
  });
  const notes = createValueNotes(storage);
  expect(notes.get('love').answers).toStrictEqual({ 'love-reflection-02': 'Kept' });
  expect([notes.get('trust'), notes.get('kindness')]).toStrictEqual([DEFAULT_NOTE, DEFAULT_NOTE]);
  expect(
    toNote({ answers: { 'love-reflection-01': 'Kept?' } }, 'no-such-value').answers,
    'unknown values have no questions',
  ).toStrictEqual({});
});

test('edits stay unsaved, across values, until save writes them all at once', () => {
  const storage = memoryStorage();
  const notes = createValueNotes(storage);
  const writes = vi.spyOn(storage, 'setItem');
  notes.edit('love', note({ definition: 'Care' }));
  notes.edit('trust', note({ reflection: 'Keep promises' }));
  notes.edit('honesty', note({ reflection: 'Say it kindly' }));
  expect(notes.get('love'), 'edits are visible before saving').toStrictEqual(note({ definition: 'Care' }));
  expect(notes.unsavedIds()).toStrictEqual(new Set(['love', 'trust', 'honesty']));
  expect(writes).not.toHaveBeenCalled();
  expect(createValueNotes(storage).get('love'), 'a reload before saving loses edits').toStrictEqual(DEFAULT_NOTE);

  notes.save();
  expect(writes, 'one storage write for every value').toHaveBeenCalledTimes(1);
  expect(Object.keys(savedNotes(storage))).toStrictEqual(['love', 'trust', 'honesty']);
  expect(notes.unsavedIds().size).toBe(0);
});

test('editing back to the saved note leaves nothing to save', () => {
  const notes = createValueNotes(memoryStorage());
  notes.edit('love', note({ definition: 'Care' }));
  notes.save();
  notes.edit('love', note({ definition: 'Care, daily' }));
  expect(notes.unsavedIds()).toStrictEqual(new Set(['love']));
  notes.edit('love', note({ definition: 'Care' }));
  expect(notes.unsavedIds().size).toBe(0);
  expect(notes.get('love')).toStrictEqual(note({ definition: 'Care' }));
});

test('user text is kept exactly as written, up to the length limit', () => {
  const storage = memoryStorage();
  const notes = createValueNotes(storage);
  const text = '  Line one\n\n  <b>Line two</b> & "quotes" 🌱  ';
  notes.edit('love', note({ definition: text, reflection: 'x'.repeat(MAX_NOTE_LENGTH + 10) }));
  expect(notes.get('love').reflection.length).toBe(MAX_NOTE_LENGTH);
  notes.save();
  expect(createValueNotes(storage).get('love').definition).toBe(text);
  expect(savedNotes(storage).love?.reflection.length).toBe(MAX_NOTE_LENGTH);
});

test('saving an empty note removes it, and the last removal clears the storage key', () => {
  const { storage, notes } = sharedStorage();
  notes.edit('love', note({ definition: 'Care' }));
  notes.edit('trust', note({ reflection: 'Keep promises' }));
  notes.save();
  notes.edit('love', DEFAULT_NOTE);
  notes.save();
  expect(Object.keys(savedNotes(storage))).toStrictEqual(['trust']);
  notes.edit('trust', DEFAULT_NOTE);
  notes.save();
  expectOnlyNotesRemoved(storage);
});

test('unknown value IDs are ignored', () => {
  const storage = memoryStorage();
  const notes = createValueNotes(storage);
  expect(isValueId('outdated-id')).toBe(false);
  notes.edit('outdated-id', note({ definition: 'Ignored' }));
  expect(notes.get('outdated-id')).toStrictEqual(DEFAULT_NOTE);
  expect(notes.unsavedIds().size).toBe(0);
  notes.save();
  expect(storage.getItem(NOTES_STORAGE_KEY)).toBe(null);
});

test('clear removes every saved and unsaved note, and only the notes key', () => {
  const { storage, notes } = sharedStorage();
  const ids = ['courage', 'honesty'];
  for (const id of ids) notes.edit(id, note({ reflection: `Living ${id}` }));
  notes.save();
  notes.edit('love', note({ definition: 'Unsaved' }));
  notes.clear();
  expectOnlyNotesRemoved(storage);
  expect(notes.unsavedIds().size).toBe(0);
  const reloaded = createValueNotes(storage);
  for (const id of [...ids, 'love']) {
    expect(notes.get(id)).toStrictEqual(DEFAULT_NOTE);
    expect(reloaded.get(id)).toStrictEqual(DEFAULT_NOTE);
  }
});

test('malformed or outdated saved notes are ignored and normalized', () => {
  for (const raw of ['{broken', 'null', '"text"', '42', '[]', '[{"definition":"x"}]']) {
    const storage = memoryStorage({ [NOTES_STORAGE_KEY]: raw });
    expect(createValueNotes(storage).get('love'), raw).toStrictEqual(DEFAULT_NOTE);
    expect(storage.getItem(NOTES_STORAGE_KEY), raw).toBe(null);
  }
  // Written as raw JSON because an object literal would treat __proto__ as the prototype.
  const storage = memoryStorage({
    [NOTES_STORAGE_KEY]: `{
      "love": { "definition": "Care", "reflection": 7, "extra": "dropped" },
      "trust": "not an object",
      "honesty": null,
      "courage": { "definition": "", "reflection": "" },
      "outdated-id": { "definition": "Gone" },
      "__proto__": { "definition": "Not a value" },
      "kindness": { "reflection": "${'y'.repeat(MAX_NOTE_LENGTH + 1)}" },
      "joy": { "principles": ["Dance when I can"] }
    }`,
  });
  const notes = createValueNotes(storage);
  expect('definition' in {}, 'saved data cannot pollute object prototypes').toBe(false);
  expect(notes.get('love'), 'notes saved before principles existed still load').toStrictEqual(
    note({ definition: 'Care' }),
  );
  expect(notes.get('kindness').reflection.length).toBe(MAX_NOTE_LENGTH);
  expect(notes.get('joy').principles).toStrictEqual(['Dance when I can']);
  expect(Object.keys(savedNotes(storage)), 'empty and invalid notes are dropped').toStrictEqual([
    'love',
    'kindness',
    'joy',
  ]);
  expect(savedNotes(storage).love).toStrictEqual(note({ definition: 'Care' }));
});

test('notes keep working in memory when storage is unavailable', () => {
  // `undefined` falls back to browserStorage(), which finds no `window` in Node.
  for (const storage of [blockedStorage(), undefined]) {
    const notes = createValueNotes(storage);
    notes.edit('love', note({ definition: 'Still here' }));
    notes.save();
    expect(notes.get('love')).toStrictEqual(note({ definition: 'Still here' }));
    expect(notes.isPersistenceAvailable()).toBe(false);
    notes.clear();
    expect(notes.get('love')).toStrictEqual(DEFAULT_NOTE);
  }
});
