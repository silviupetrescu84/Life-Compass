import { editDistance, indexWords, searchWords } from '../../shared/fuzzy';
import type { Value } from './values.types';

/** Where a value's text comes from, each weighted by how much a match there says about the value. */
const WEIGHTS = { name: 15, description: 6, action: 4, category: 3, question: 3, connection: 1 } as const;
type FieldKind = keyof typeof WEIGHTS;

/** How well a query word matches a word of the library. */
const QUALITY = { exact: 1, prefix: 0.8, oneEdit: 0.6, twoEdits: 0.4 } as const;

/** Words too common to tell values apart; they are left out of a query that has other words. */
const STOP_WORDS = new Set(['a', 'an', 'and', 'the', 'of', 'to', 'in', 'on', 'for', 'with', 'or', 'is', 'my', 'your']);

interface Field {
  readonly kind: FieldKind;
  /** Shown on a value's card to say why it matched; null where the card already shows the text. */
  readonly reason: string | null;
  /** Each word once. */
  readonly words: readonly string[];
}

export interface ValueMatch {
  readonly value: Value;
  /** Why it matched, such as 'Action: Plan a small thoughtful gesture', when the card does not show it. */
  readonly reason: string | null;
}

export interface SearchResult {
  /** The values matching, best first; all values in library order for an empty query. */
  readonly matches: readonly ValueMatch[];
  /** The query as it was understood, when a word had no match and a close one was used instead. */
  readonly closeTo: string | null;
}

const sum = (numbers: readonly number[]): number => numbers.reduce((total, number) => total + number, 0);

/** How many letters a query word may be off by, so short words do not match everything. */
const allowedEdits = (word: string): number => (word.length < 4 ? 0 : word.length < 9 ? 1 : 2);

/**
 * Search over everything the library says about each value: its name, description, category, actions,
 * reflection questions, and connections. A query matches a value when each of its words starts a word there,
 * or, if a word starts none anywhere, is a letter or two off one, to forgive typing mistakes.
 */
export function createValueSearch(values: readonly Value[]) {
  const field = (kind: FieldKind, text: string, reason: string | null = null): Field => ({
    kind,
    reason,
    words: [...new Set(indexWords(text))],
  });
  const indexed = values.map((value) => ({
    value,
    fields: [
      field('name', value.name),
      field('description', value.description),
      field('category', value.category),
      ...value.actions.map((action) => field('action', action, `Action: ${action}`)),
      ...value.reflectionQuestions.map(({ text }) => field('question', text, `Question: ${text}`)),
      ...value.connections.map(({ explanation }) => field('connection', explanation, `Connection: ${explanation}`)),
    ],
  }));
  /** How often each word appears in the library, to prefer the common one of two close words. */
  const frequency = new Map<string, number>();
  for (const { fields } of indexed) {
    for (const { words } of fields) for (const word of words) frequency.set(word, (frequency.get(word) ?? 0) + 1);
  }

  /**
   * How well a query word matches each word of the library that it matches at all. Close words count only
   * when no word equals or starts with the query word, so "love" does not also find "live".
   */
  function matchesOf(queryWord: string): { readonly quality: ReadonlyMap<string, number>; readonly closest?: string } {
    const quality = new Map<string, number>();
    for (const word of frequency.keys()) {
      if (word === queryWord) quality.set(word, QUALITY.exact);
      else if (word.startsWith(queryWord)) quality.set(word, QUALITY.prefix);
    }
    if (quality.size > 0) return { quality };
    const limit = allowedEdits(queryWord);
    let closest: { word: string; edits: number; count: number } | undefined;
    for (const [word, count] of frequency) {
      const edits = editDistance(queryWord, word, limit);
      if (edits > limit) continue;
      quality.set(word, edits === 1 ? QUALITY.oneEdit : QUALITY.twoEdits);
      if (!closest || edits < closest.edits || (edits === closest.edits && count > closest.count)) {
        closest = { word, edits, count };
      }
    }
    return { quality, closest: closest?.word };
  }

  return {
    /** The values matching `query` in `category`, or in every category when it is null. */
    search(query: string, category: string | null): SearchResult {
      const inCategory = indexed.filter(({ value }) => category === null || value.category === category);
      const allWords = searchWords(query);
      const queryWords = allWords.some((word) => !STOP_WORDS.has(word))
        ? allWords.filter((word) => !STOP_WORDS.has(word))
        : allWords;
      if (queryWords.length === 0) {
        return { matches: inCategory.map(({ value }) => ({ value, reason: null })), closeTo: null };
      }
      const perWord = queryWords.map((word) => ({ word, ...matchesOf(word) }));
      const scored = inCategory.flatMap(({ value, fields }) => {
        // How well each field matches each query word, weighted by the field.
        const rows = fields.map((item) => ({
          item,
          scores: perWord.map(
            ({ quality }) => WEIGHTS[item.kind] * Math.max(0, ...item.words.map((word) => quality.get(word) ?? 0)),
          ),
        }));
        // Every row has a score for each query word.
        const best = perWord.map((_, index) => Math.max(...rows.map(({ scores }) => scores[index]!)));
        if (best.some((score) => score === 0)) return [];
        // Words found together, as in one action, count again, and that field explains the match.
        const together = rows
          .filter(({ scores }) => scores.every((score) => score > 0))
          .map(({ item, scores }) => ({ item, score: sum(scores) }))
          .sort((a, b) => b.score - a.score)[0];
        return [{ value, reason: together?.item.reason ?? null, score: sum(best) + (together?.score ?? 0) }];
      });
      // Array sort is stable, so values scoring the same stay in library order.
      const matches = scored.sort((a, b) => b.score - a.score).map(({ value, reason }) => ({ value, reason }));
      // A guess is worth mentioning only when it finds something.
      const corrected = matches.length > 0 && perWord.some(({ closest }) => closest !== undefined);
      return {
        matches,
        closeTo: corrected ? perWord.map(({ word, closest }) => closest ?? word).join(' ') : null,
      };
    },
  };
}

export type ValueSearch = ReturnType<typeof createValueSearch>;
