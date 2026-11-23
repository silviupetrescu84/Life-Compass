import { expect, test } from 'vitest';
import { QUESTION_COUNT, QUESTIONS, SUGGESTED_VALUE_COUNT, type QuizQuestion } from '../../src/features/quiz/quiz.data';
import {
  categoryScores,
  EXPLORATORY,
  nextQuestion,
  rankValues,
  scoreValues,
  shuffledExploratory,
  type Answered,
} from '../../src/features/quiz/quiz';
import { isValueId, valueCategories, values } from '../../src/features/values/values.data';
import { seededRandom } from '../../src/shared/random';
import { required } from '../support/dom';

const question = (id: string) =>
  required(
    QUESTIONS.find((item) => item.id === id),
    id,
  );
/** Answers a question with its answer at `index`. */
const answer = (id: string, index = 0): Answered => ({ question: question(id), answer: question(id).options[index]! });
const categoryOf = (id: string) =>
  required(
    values.find((value) => value.id === id),
    id,
  ).category;
const valuesOf = (item: QuizQuestion) => new Set(item.options.flatMap(({ valueIds }) => valueIds));
const shared = (item: QuizQuestion, answers: readonly Answered[]) => {
  const seen = new Set(answers.flatMap(({ answer: chosen }) => chosen.valueIds));
  return [...valuesOf(item)].filter((id) => seen.has(id)).length;
};
const first = () => 0;
const last = () => 0.999;

test('the quiz has 6 exploratory questions and 2 focused ones for every category, naming real values', () => {
  expect([QUESTION_COUNT, SUGGESTED_VALUE_COUNT]).toStrictEqual([5, 6]);
  expect(EXPLORATORY.map(({ id }) => id)).toStrictEqual([
    'explore_01',
    'explore_02',
    'explore_03',
    'explore_04',
    'explore_05',
    'explore_06',
  ]);
  for (const { name } of valueCategories) {
    expect(
      QUESTIONS.filter((item) => item.stage === 'focus' && item.category === name),
      name,
    ).toHaveLength(2);
  }
  expect(QUESTIONS).toHaveLength(30);
  for (const item of QUESTIONS) {
    expect(item.options.length, item.id).toBeGreaterThanOrEqual(5);
    for (const { valueIds } of item.options) expect(valueIds.every(isValueId), item.id).toBe(true);
  }
});

test('the exploratory questions come in a random order: all six, different from one time to the next', () => {
  const orders = ['a', 'b', 'c', 'd'].map((seed) => shuffledExploratory(seededRandom(seed)).map(({ id }) => id));
  for (const order of orders) expect([...order].sort()).toStrictEqual(EXPLORATORY.map(({ id }) => id));
  expect(new Set(orders.map((order) => order.join())).size, 'not always the same order').toBeGreaterThan(1);
  expect(shuffledExploratory(seededRandom('a')), 'the same randomness, the same order').toStrictEqual(
    shuffledExploratory(seededRandom('a')),
  );
});

test('each answer adds a point to its values; values rank by questions supporting them, then points, then library order', () => {
  // "A real conversation with someone close": connection, presence, love.
  // "Caring for someone and showing warmth": love, affection.
  const answers = [answer('explore_01', 0), answer('focus_01_1', 0)];
  expect(answers.map(({ answer: chosen }) => chosen.valueIds)).toStrictEqual([
    ['connection', 'presence', 'love'],
    ['love', 'affection'],
  ]);
  expect(scoreValues(answers).get('love')).toStrictEqual({ points: 2, questions: 2 });
  expect(scoreValues(answers).get('presence')).toStrictEqual({ points: 1, questions: 1 });
  const byLibrary = ['connection', 'presence', 'affection'].sort(
    (a, b) => values.findIndex(({ id }) => id === a) - values.findIndex(({ id }) => id === b),
  );
  expect(rankValues(answers)).toStrictEqual(['love', ...byLibrary]);
  expect(rankValues(answers, 2)).toStrictEqual(['love', byLibrary[0]]);

  const expected = new Map<string, number>();
  for (const [id, points] of [
    ['connection', 1],
    ['presence', 1],
    ['love', 2],
    ['affection', 1],
  ] as const) {
    expected.set(categoryOf(id), (expected.get(categoryOf(id)) ?? 0) + points);
  }
  expect(categoryScores(answers)).toStrictEqual(expected);
});

test('the second question is the other exploratory question sharing the fewest values with the first answer', () => {
  const answers = [answer('explore_01', 0)];
  const candidates = EXPLORATORY.filter(({ id }) => id !== 'explore_01');
  const fewest = Math.min(...candidates.map((item) => shared(item, answers)));
  const tied = candidates.filter((item) => shared(item, answers) === fewest);
  expect(nextQuestion(answers, first)).toBe(tied[0]);
  expect(nextQuestion(answers, last), 'ties are broken at random').toBe(tied.at(-1));
  expect(fewest).toBeLessThan(Math.max(...candidates.map((item) => shared(item, answers))));
});

test('the third question is the first focused question of the category the answers point to most', () => {
  for (const answers of [
    [answer('explore_01', 0), answer('explore_02', 3)],
    [answer('explore_03', 2), answer('explore_05', 6)],
  ]) {
    const scores = categoryScores(answers);
    const top = Math.max(...scores.values());
    const strongest = [...scores].filter(([, score]) => score === top).map(([category]) => category);
    for (const random of [first, last]) {
      const chosen = required(nextQuestion(answers, random), 'third question');
      expect(chosen.stage).toBe('focus');
      expect(strongest).toContain(chosen.category);
      expect(chosen, 'the first of its category').toBe(QUESTIONS.find(({ category }) => category === chosen.category));
    }
  }
});

test('the fourth question brings in the most new values from a category no answer has touched', () => {
  const answers = [answer('explore_01', 0), answer('explore_02', 3), answer('focus_01_1', 1)];
  const touched = new Set(answers.flatMap(({ answer: chosen }) => chosen.valueIds).map(categoryOf));
  const candidates = QUESTIONS.filter(
    (item) => item.stage === 'focus' && !touched.has(item.category!) && item.id !== 'focus_01_1',
  );
  const newValues = (item: QuizQuestion) => valuesOf(item).size - shared(item, answers);
  const most = Math.max(...candidates.map(newValues));
  const chosen = required(nextQuestion(answers, first), 'fourth question');
  expect([chosen.stage, touched.has(chosen.category!), newValues(chosen)]).toStrictEqual(['focus', false, most]);
});

test('the fifth question shares no values with the answers so far when there is one; then the quiz is over', () => {
  const answers = [answer('explore_01', 0), answer('explore_02', 3), answer('focus_01_1', 1), answer('focus_06_1', 0)];
  const chosen = required(nextQuestion(answers, first), 'fifth question');
  expect(answers.map(({ question: asked }) => asked)).not.toContain(chosen);
  expect(shared(chosen, answers)).toBe(0);
  expect(nextQuestion([...answers, { question: chosen, answer: chosen.options[0]! }], first)).toBe(undefined);
  expect(nextQuestion([], first), 'the first question is the person\u2019s own choice').toBe(undefined);
});

test('a whole quiz asks five different questions and chooses six values, whatever the answers', () => {
  for (let run = 0; run < 50; run++) {
    const random = seededRandom(`run ${run}`);
    const answers: Answered[] = [];
    let asked: QuizQuestion | undefined = shuffledExploratory(random)[0];
    while (asked) {
      answers.push({ question: asked, answer: asked.options[Math.floor(random() * asked.options.length)]! });
      asked = nextQuestion(answers, random);
    }
    expect(new Set(answers.map(({ question: item }) => item.id)).size, `run ${run}`).toBe(QUESTION_COUNT);
    const chosen = rankValues(answers);
    expect(chosen, `run ${run}`).toHaveLength(SUGGESTED_VALUE_COUNT);
    expect(chosen.every(isValueId)).toBe(true);
  }
});
