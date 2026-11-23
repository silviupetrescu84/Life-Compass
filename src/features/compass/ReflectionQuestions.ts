import { createTextArea } from '../../shared/components/TextArea';
import { MAX_NOTE_LENGTH, type ReflectionAnswers } from '../values/values.notes';
import type { ReflectionQuestion } from '../values/values.types';

// Shows every reflection question of one value, each with a text box for an answer. Every change is reported
// through onChange; the notes form keeps it as an unsaved edit until Save. Element IDs start with idPrefix.
export function createReflectionQuestions(onChange: (answers: ReflectionAnswers) => void, idPrefix: string) {
  const element = document.createElement('section');
  element.className = 'reflection-questions';
  element.setAttribute('aria-labelledby', `${idPrefix}reflection-questions-title`);
  element.innerHTML = `
    <h3 id="${idPrefix}reflection-questions-title">Questions to reflect on</h3>
    <p class="field-hint">Answer any that speak to you.</p>
    <div class="reflection-questions__list"></div>
  `;
  const list = element.querySelector<HTMLDivElement>('.reflection-questions__list')!;
  let answers: ReflectionAnswers = {};

  function field({ id, text }: ReflectionQuestion): HTMLElement {
    const {
      element: wrapper,
      label,
      input,
    } = createTextArea({
      id: `${idPrefix}reflection-answer-${id}`,
      maxLength: MAX_NOTE_LENGTH,
      onInput(answer) {
        answers = { ...answers, [id]: answer };
        onChange(answers);
      },
    });
    label.textContent = text;
    input.value = answers[id] ?? '';
    return wrapper;
  }

  return {
    element,
    /** Shows a value's questions with the answers given so far, replacing whatever was shown before. */
    show(questions: readonly ReflectionQuestion[], valueAnswers: ReflectionAnswers): void {
      answers = valueAnswers;
      list.replaceChildren(...questions.map(field));
    },
  };
}
