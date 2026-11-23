import { nextQuestion, rankValues, shuffledExploratory, type Answered } from './quiz';
import { QUESTION_COUNT, type QuizAnswer, type QuizQuestion } from './quiz.data';

export interface QuizScreenOptions {
  /** Receives the values the answers point to most, once every question is answered. */
  readonly onFinish: (valueIds: readonly string[]) => void;
  /** Leaves the quiz unfinished; nothing is kept. */
  readonly onLeave: () => void;
  /** Randomness for the order of the first questions and for ties; tests pass their own. */
  readonly random?: () => number;
}

// The values quiz: the person chooses which exploratory question to answer first from a list, in a new
// random order each time, then answers one question at a time, each chosen from the answers so far.
export function createQuizScreen({ onFinish, onLeave, random = () => Math.random() }: QuizScreenOptions) {
  const element = document.createElement('section');
  element.className = 'quiz-screen';
  element.hidden = true;
  element.innerHTML = `
    <button type="button" class="text-button quiz-leave">Back to choosing values</button>
    <div class="introduction compass-introduction">
      <p class="eyebrow">VALUES QUIZ</p>
      <h1 tabindex="-1">Discover what matters to you</h1>
      <p class="introduction__description">${QUESTION_COUNT} questions suggest values to start from. They are a starting point, not a verdict: you can change any of them.</p>
    </div>
    <p class="quiz-progress"></p>
    <div class="quiz-body"></div>
    <button type="button" class="text-button quiz-back" hidden>Back</button>
  `;
  const progress = element.querySelector<HTMLElement>('.quiz-progress')!;
  const body = element.querySelector<HTMLElement>('.quiz-body')!;
  const back = element.querySelector<HTMLButtonElement>('.quiz-back')!;
  let order: readonly QuizQuestion[] = [];
  let answers: Answered[] = [];
  /** The question being asked, or null while the first one is chosen from the list. */
  let current: QuizQuestion | null = null;
  /** The question open in the list of first questions. */
  let expanded: QuizQuestion | null = null;

  function answerList(question: QuizQuestion): HTMLUListElement {
    const list = document.createElement('ul');
    list.className = 'quiz-answers';
    list.id = `quiz-answers-${question.id}`;
    for (const answer of question.options) {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'quiz-answer';
      button.textContent = answer.text;
      button.addEventListener('click', () => choose(question, answer));
      item.append(button);
      list.append(item);
    }
    return list;
  }

  /** The first questions, each a button that opens its answers, one at a time. */
  function renderChoices(): void {
    const list = document.createElement('ul');
    list.className = 'quiz-questions';
    for (const question of order) {
      const item = document.createElement('li');
      const heading = document.createElement('h2');
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'quiz-question';
      toggle.textContent = question.question;
      const answersList = answerList(question);
      const open = question === expanded;
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-controls', answersList.id);
      answersList.hidden = !open;
      toggle.addEventListener('click', () => {
        expanded = open ? null : question;
        renderChoices();
        body.querySelector<HTMLButtonElement>(`[aria-controls="${answersList.id}"]`)!.focus();
      });
      heading.append(toggle);
      item.append(heading, answersList);
      list.append(item);
    }
    const hint = document.createElement('p');
    hint.className = 'quiz-hint';
    hint.textContent = 'Choose the question you would like to answer first.';
    body.replaceChildren(hint, list);
  }

  function renderQuestion(question: QuizQuestion): void {
    const heading = document.createElement('h2');
    heading.className = 'quiz-current';
    heading.tabIndex = -1;
    heading.textContent = question.question;
    body.replaceChildren(heading, answerList(question));
  }

  function render(): void {
    progress.textContent = `Question ${answers.length + 1} of ${QUESTION_COUNT}`;
    back.hidden = current === null;
    if (current) renderQuestion(current);
    else renderChoices();
  }

  function choose(question: QuizQuestion, answer: QuizAnswer): void {
    answers.push({ question, answer });
    if (answers.length === QUESTION_COUNT) {
      onFinish(rankValues(answers));
      return;
    }
    // Until the last question is answered, there is always a next one.
    current = nextQuestion(answers, random)!;
    render();
    body.querySelector<HTMLElement>('.quiz-current')!.focus();
  }

  back.addEventListener('click', () => {
    const { question } = answers.pop()!;
    current = answers.length === 0 ? null : question;
    expanded = question;
    render();
    body.querySelector<HTMLElement>(current ? '.quiz-current' : '[aria-expanded="true"]')!.focus();
  });
  element.querySelector('.quiz-leave')!.addEventListener('click', onLeave);

  return {
    element,
    /** Starts afresh, with the first questions in a new order. */
    start(): void {
      order = shuffledExploratory(random);
      answers = [];
      current = null;
      expanded = null;
      render();
    },
  };
}
