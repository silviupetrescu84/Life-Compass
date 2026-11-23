export interface AddFormOptions {
  /** The text field's ID, unique on the page. */
  readonly id: string;
  readonly label: string;
  readonly maxLength: number;
  /** The ID of a hint describing what to add. */
  readonly describedBy: string;
  /** Receives the text, trimmed; empty text is never added. */
  readonly onAdd: (text: string) => void;
}

// A labelled text field with an Add button, for adding items to a list. Enter adds too, and the field is
// emptied and focused again, ready for the next one.
export function createAddForm({ id, label, maxLength, describedBy, onAdd }: AddFormOptions) {
  const element = document.createElement('form');
  element.className = 'add-form';
  element.innerHTML = `
    <label></label>
    <div class="add-form__row">
      <input type="text" autocomplete="off" />
      <button type="submit" class="primary-button">Add</button>
    </div>
  `;
  const labelElement = element.querySelector('label')!;
  const input = element.querySelector('input')!;
  const button = element.querySelector('button')!;
  labelElement.htmlFor = input.id = id;
  labelElement.textContent = label;
  input.maxLength = maxLength;
  input.setAttribute('aria-describedby', describedBy);

  element.addEventListener('submit', (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (text === '' || input.disabled) return;
    input.value = '';
    onAdd(text);
    input.focus();
  });

  return {
    element,
    input,
    /** Stops adding, such as when the list is full. */
    setFull(full: boolean): void {
      input.disabled = button.disabled = full;
    },
    clear(): void {
      input.value = '';
    },
  };
}
