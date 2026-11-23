import { pick } from '../../shared/random';
import { values } from '../values/values.data';
import { QUESTIONS, SUGGESTED_VALUE_COUNT, type QuizAnswer, type QuizQuestion } from './quiz.data';

/** A question and the answer chosen for it. */
export interface Answered {
  readonly question: QuizQuestion;
  readonly answer: QuizAnswer;
}

export const EXPLORATORY = QUESTIONS.filter((question) => question.stage === 'explore');
const FOCUSED = QUESTIONS.filter((question) => question.stage === 'focus');
const libraryOrder = new Map(values.map((value, index) => [value.id, index]));
const categoryOf = new Map(values.map((value) => [value.id, value.category]));

/** The exploratory questions in a new random order, for choosing the first question. */
export function shuffledExploratory(random: () => number): QuizQuestion[] {
  return pick(EXPLORATORY, EXPLORATORY.length, random);
}

/** Each value's points (one per answer naming it) and how many answered questions supported it. */
export function scoreValues(answers: readonly Answered[]): Map<string, { points: number; questions: number }> {
  const points = new Map<string, number>();
  const supporters = new Map<string, Set<string>>();
  for (const { question, answer } of answers) {
    for (const id of answer.valueIds) {
      points.set(id, (points.get(id) ?? 0) + 1);
      supporters.set(id, (supporters.get(id) ?? new Set()).add(question.id));
    }
  }
  return new Map([...points].map(([id, total]) => [id, { points: total, questions: supporters.get(id)!.size }]));
}

/**
 * The values the answers point to most: first by how many answered questions supported them, then by
 * points, then in the order of the values library, so equal values always come out the same way.
 */
export function rankValues(answers: readonly Answered[], count = SUGGESTED_VALUE_COUNT): string[] {
  return [...scoreValues(answers)]
    .sort(
      ([a, first], [b, second]) =>
        second.questions - first.questions ||
        second.points - first.points ||
        libraryOrder.get(a)! - libraryOrder.get(b)!,
    )
    .slice(0, count)
    .map(([id]) => id);
}

/** How strongly the answers point to each category: the points of its values. Used only to choose questions. */
export function categoryScores(answers: readonly Answered[]): Map<string, number> {
  const scores = new Map<string, number>();
  for (const [id, { points }] of scoreValues(answers)) {
    const category = categoryOf.get(id)!;
    scores.set(category, (scores.get(category) ?? 0) + points);
  }
  return scores;
}

/** The item scoring highest, with ties broken at random. */
function best<T>(items: readonly T[], score: (item: T) => number, random: () => number): T | undefined {
  const top = Math.max(...items.map(score));
  const tied = items.filter((item) => score(item) === top);
  return tied[Math.floor(random() * tied.length)];
}

/** Every value a question's answers point to. */
const valuesOf = (question: QuizQuestion) => new Set(question.options.flatMap((answer) => answer.valueIds));

/**
 * The question to ask after these answers, or undefined once the quiz is over. The first question is the
 * person's own choice of the exploratory ones. Then:
 * 2. the other exploratory question sharing the fewest values with the answers so far;
 * 3. the first focused question of the category the answers point to most;
 * 4. a focused question from a category no answer has touched, bringing in the most new values;
 * 5. any unused question sharing no values with the answers so far, or as few as there are.
 */
export function nextQuestion(answers: readonly Answered[], random: () => number): QuizQuestion | undefined {
  const asked = new Set(answers.map(({ question }) => question.id));
  const unused = (pool: readonly QuizQuestion[]) => pool.filter((question) => !asked.has(question.id));
  const seen = new Set(scoreValues(answers).keys());
  const shared = (question: QuizQuestion) => [...valuesOf(question)].filter((id) => seen.has(id)).length;
  switch (answers.length) {
    case 1:
      return best(unused(EXPLORATORY), (question) => -shared(question), random);
    case 2: {
      const scores = categoryScores(answers);
      const strongest = best([...scores.keys()], (category) => scores.get(category)!, random);
      return FOCUSED.find((question) => question.category === strongest);
    }
    case 3: {
      // Three answers name at most nine values, so some of the twelve categories are always untouched.
      const touched = new Set(categoryScores(answers).keys());
      const untouched = unused(FOCUSED).filter((question) => !touched.has(question.category!));
      return best(untouched, (question) => valuesOf(question).size - shared(question), random);
    }
    case 4:
      return best(unused(QUESTIONS), (question) => -shared(question), random);
    default:
      return undefined;
  }
}
