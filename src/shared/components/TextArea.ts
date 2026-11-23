export interface TextAreaOptions {
  /** The text box's ID, unique on the page. */
  readonly id: string;
  /** A line under the label saying what to write, read out with the text box. */
  readonly hint?: string;
  readonly maxLength: number;
  /** Receives the text after every change. */
  readonly onInput: (text: string) => void;
}

/** A labelled text box for a few sentences, with an optional hint. The caller sets the label's text. */
export function createTextArea({ id, hint, maxLength, onInput }: TextAreaOptions) {
  const element = document.createElement('div');
  element.className = 'text-field';
  const label = document.createElement('label');
  label.htmlFor = id;
  const input = document.createElement('textarea');
  input.id = id;
  input.rows = 4;
  input.maxLength = maxLength;
  input.addEventListener('input', () => onInput(input.value));
  element.append(label);
  if (hint) {
    const description = document.createElement('p');
    description.id = `${id}-hint`;
    description.className = 'field-hint';
    description.textContent = hint;
    input.setAttribute('aria-describedby', description.id);
    element.append(description);
  }
  element.append(input);
  return { element, label, input };
}
