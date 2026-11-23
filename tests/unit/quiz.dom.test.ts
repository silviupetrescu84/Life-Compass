// @vitest-environment happy-dom
import { expect, test, vi } from 'vitest';
import {
  EXPLORATORY,
  nextQuestion,
  rankValues,
  shuffledExploratory,
  type Answered,
} from '../../src/features/quiz/quiz';
import { QUESTION_COUNT, type QuizQuestion } from '../../src/features/quiz/quiz.data';
import { createQuizScreen } from '../../src/features/quiz/QuizScreen';
import { seededRandom } from '../../src/shared/random';
import { $, $$, findByText, text } from '../support/dom';

/** Always the first option: the quiz file's own order, and the first of any tie. */
const first = () => 0;

function mountQuiz(random: () => number = first) {
  const onFinish = vi.fn();
  const onLeave = vi.fn();
  const quiz = createQuizScreen({ onFinish, onLeave, random });
  document.body.replaceChildren(quiz.element);
  quiz.element.hidden = false;
  quiz.start();
  const root = quiz.element;
  return {
    quiz,
    root,
    onFinish,
    onLeave,
    listed: () => $$(root, '.quiz-question').map((button) => button.textContent),
    toggle: (question: QuizQuestion) => findByText<HTMLButtonElement>(root, '.quiz-question', question.question),
    answers: () => $$<HTMLButtonElement>(root, '.quiz-answers:not([hidden]) .quiz-answer'),
    asked: () => text(root, '.quiz-current'),
    progress: () => text(root, '.quiz-progress'),
    back: $<HTMLButtonElement>(root, '.quiz-back'),
  };
}

test('the quiz starts with the six exploratory questions, closed, in a new random order each time', () => {
  const random = seededRandom('orders');
  const { root, quiz, listed, progress, back } = mountQuiz(random);
  expect(text(root, 'h1')).toBe('Discover what matters to you');
  expect(progress()).toBe('Question 1 of 5');
  expect(text(root, '.quiz-hint')).toBe('Choose the question you would like to answer first.');
  expect(back.hidden).toBe(true);
  expect([...listed()].sort()).toStrictEqual(EXPLORATORY.map(({ question }) => question).sort());
  for (const button of $$(root, '.quiz-question')) {
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect($(root, `#${button.getAttribute('aria-controls')!}`).hidden).toBe(true);
  }
  const orders = new Set([listed().join()]);
  for (let visit = 0; visit < 4; visit++) {
    quiz.start();
    orders.add(listed().join());
  }
  expect(orders.size, 'a new order on each visit').toBeGreaterThan(1);
});

test('clicking a question opens its answers and closes any other; clicking again closes it', () => {
  const { toggle, answers } = mountQuiz();
  const [one, two] = EXPLORATORY as [QuizQuestion, QuizQuestion];
  toggle(one).click();
  expect(toggle(one).getAttribute('aria-expanded')).toBe('true');
  expect(document.activeElement, 'focus stays on the question').toBe(toggle(one));
  expect(answers().map((button) => button.textContent)).toStrictEqual(one.options.map(({ text: answer }) => answer));
  toggle(two).click();
  expect([toggle(one).getAttribute('aria-expanded'), toggle(two).getAttribute('aria-expanded')]).toStrictEqual([
    'false',
    'true',
  ]);
  expect(answers()).toHaveLength(two.options.length);
  toggle(two).click();
  expect(answers()).toHaveLength(0);
});

test('after the first answer, one question at a time is asked, chosen from the answers; the fifth finishes the quiz', () => {
  const { toggle, answers, asked, progress, back, onFinish } = mountQuiz();
  const opening = shuffledExploratory(first)[0]!;
  toggle(opening).click();
  answers()[0]!.click();
  const given: Answered[] = [{ question: opening, answer: opening.options[0]! }];
  for (let step = 2; step <= QUESTION_COUNT; step++) {
    const expected = nextQuestion(given, first)!;
    expect([asked(), progress()], `question ${step}`).toStrictEqual([expected.question, `Question ${step} of 5`]);
    expect(document.activeElement?.textContent, 'focus moves to the new question').toBe(expected.question);
    expect(back.hidden).toBe(false);
    expect(answers().map((button) => button.textContent)).toStrictEqual(
      expected.options.map(({ text: answer }) => answer),
    );
    answers()[0]!.click();
    given.push({ question: expected, answer: expected.options[0]! });
  }
  expect(onFinish).toHaveBeenCalledExactlyOnceWith(rankValues(given));
  expect(onFinish.mock.calls[0]![0]).toHaveLength(6);
});

test('Back returns to the previous question with its answer cleared; from the second, to the list with the first open', () => {
  const { toggle, answers, asked, progress, back, listed } = mountQuiz();
  const opening = shuffledExploratory(first)[0]!;
  toggle(opening).click();
  answers()[2]!.click();
  const second = asked();
  answers()[0]!.click();
  expect(progress()).toBe('Question 3 of 5');

  back.click();
  expect([asked(), progress()]).toStrictEqual([second, 'Question 2 of 5']);
  expect(document.activeElement?.textContent).toBe(second);
  back.click();
  expect(listed()).toHaveLength(6);
  expect([progress(), back.hidden]).toStrictEqual(['Question 1 of 5', true]);
  expect(toggle(opening).getAttribute('aria-expanded'), 'the first question is open again').toBe('true');
  expect(document.activeElement).toBe(toggle(opening));
  answers()[1]!.click();
  expect(progress(), 'and can be answered again').toBe('Question 2 of 5');
});

test('leaving the quiz keeps nothing', () => {
  const { root, onLeave, onFinish } = mountQuiz();
  $(root, '.quiz-leave').click();
  expect(onLeave).toHaveBeenCalledOnce();
  expect(onFinish).not.toHaveBeenCalled();
  expect(text(root, '.quiz-leave')).toBe('Back to choosing values');
});
