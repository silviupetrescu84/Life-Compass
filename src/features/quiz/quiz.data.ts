import quiz from '../../../values_quiz.json' with { type: 'json' };

export interface QuizAnswer {
  readonly id: string;
  readonly text: string;
  /** The values this answer points to, each one point when chosen. */
  readonly valueIds: readonly string[];
}

export interface QuizQuestion {
  readonly id: string;
  /** Exploratory questions are broad; focused ones belong to one category of values. */
  readonly stage: 'explore' | 'focus';
  readonly category?: string;
  readonly question: string;
  readonly options: readonly QuizAnswer[];
}

/** Every question in the quiz, in the order of the quiz file. */
export const QUESTIONS: readonly QuizQuestion[] = quiz.questions.map(({ stage, ...question }) => ({
  ...question,
  stage: stage === 'explore' ? 'explore' : 'focus',
}));

/** How many questions a quiz asks. */
export const QUESTION_COUNT = quiz.settings.questionsPerSession;
/** How many values a finished quiz chooses. */
export const SUGGESTED_VALUE_COUNT = quiz.settings.maxSuggestedValues;
