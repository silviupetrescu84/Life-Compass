import { createAddForm } from '../../shared/components/AddForm';
import { MAX_PRINCIPLE_LENGTH, MAX_PRINCIPLES } from '../values/values.notes';

// Lists one value's principles, the guides someone follows to live it, so they can be added, edited, and
// deleted. Every change is reported through onChange; the notes form keeps it as an unsaved edit. Element
// IDs start with idPrefix.
export function createPrincipleList(onChange: (principles: readonly string[]) => void, idPrefix: string) {
  const element = document.createElement('section');
  element.className = 'principles';
  element.setAttribute('aria-labelledby', `${idPrefix}principles-title`);
  element.innerHTML = `
    <h3 id="${idPrefix}principles-title">Principles</h3>
    <p id="${idPrefix}principles-hint" class="field-hint"></p>
    <ul class="principles__list"></ul>
    <p class="list-count" role="status"></p>
  `;
  const hint = element.querySelector<HTMLParagraphElement>('.field-hint')!;
  const list = element.querySelector<HTMLUListElement>('.principles__list')!;
  const count = element.querySelector<HTMLParagraphElement>('.list-count')!;
  let principles: string[] = [];
  const form = createAddForm({
    id: `${idPrefix}principle-new`,
    label: 'New principle',
    maxLength: MAX_PRINCIPLE_LENGTH,
    describedBy: `${idPrefix}principles-hint`,
    onAdd(text) {
      principles.push(text);
      render();
      report();
    },
  });
  list.after(form.element);

  function report(): void {
    onChange([...principles]);
  }

  function row(principle: string, index: number): HTMLLIElement {
    const item = document.createElement('li');
    item.className = 'principle';
    const text = document.createElement('input');
    text.type = 'text';
    text.className = 'principle__text';
    text.maxLength = MAX_PRINCIPLE_LENGTH;
    text.setAttribute('aria-label', `Principle ${index + 1}`);
    text.value = principle;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'text-button';
    remove.textContent = 'Delete';
    remove.setAttribute('aria-label', `Delete: ${principle}`);
    // The last text that was not empty, restored if the principle is left empty.
    let kept = principle;

    text.addEventListener('input', () => {
      principles[index] = text.value;
      remove.setAttribute('aria-label', `Delete: ${text.value}`);
      report();
    });
    // Principles cannot be left empty; use Delete to remove one.
    text.addEventListener('change', () => {
      if (text.value.trim() === '') text.value = kept;
      kept = text.value;
      principles[index] = kept;
      remove.setAttribute('aria-label', `Delete: ${kept}`);
      report();
    });
    remove.addEventListener('click', () => {
      principles.splice(index, 1);
      render();
      const texts = list.querySelectorAll<HTMLInputElement>('.principle__text');
      (texts[index] ?? texts[index - 1] ?? form.input).focus();
      report();
    });
    item.append(text, remove);
    return item;
  }

  function render(): void {
    list.replaceChildren(...principles.map(row));
    const full = principles.length >= MAX_PRINCIPLES;
    form.setFull(full);
    count.textContent = `${principles.length} of ${MAX_PRINCIPLES} principles${full ? '. Delete one to add another.' : ''}`;
  }

  return {
    element,
    /** Shows a value's principles, replacing whatever was shown before. */
    show(valuePrinciples: readonly string[], valueName: string): void {
      principles = [...valuePrinciples];
      hint.textContent = `Up to ${MAX_PRINCIPLES} guiding principles for how you live ${valueName}.`;
      form.clear();
      render();
    },
  };
}
