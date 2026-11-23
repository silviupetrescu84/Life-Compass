import { createAddForm } from '../../shared/components/AddForm';
import { dailyActions } from '../values/daily-actions';
import { MAX_DONE_ACTION_LENGTH, MAX_DONE_ACTIONS, type DoneActions } from '../values/done-actions';
import type { Value } from '../values/values.types';

// Today's suggested actions for the value shown, each with a checkmark to record doing it, and the actions
// recorded today, which can be removed or added to. Each change is saved at once; onChange reports it.
// Element IDs start with idPrefix, so another copy on the page can keep them unique.
export function createTodayActions(doneActions: DoneActions, onChange: () => void, idPrefix = '') {
  const element = document.createElement('section');
  element.className = 'daily-actions';
  element.setAttribute('aria-labelledby', `${idPrefix}daily-actions-title`);
  element.hidden = true;
  element.innerHTML = `
    <h3 id="${idPrefix}daily-actions-title">Actions that support this value that you can do today:</h3>
    <ul class="daily-actions__suggestions"></ul>
    <h4 id="${idPrefix}done-today-title">What you did today</h4>
    <p id="${idPrefix}done-today-hint" class="field-hint">Up to ${MAX_DONE_ACTIONS} a day: tick one above, or add your own.</p>
    <ul class="done-today" aria-labelledby="${idPrefix}done-today-title"></ul>
    <p class="list-count" role="status"></p>
  `;
  const suggestions = element.querySelector<HTMLUListElement>('.daily-actions__suggestions')!;
  const list = element.querySelector<HTMLUListElement>('.done-today')!;
  const count = element.querySelector<HTMLElement>('.list-count')!;
  const form = createAddForm({
    id: `${idPrefix}done-action-new`,
    label: 'Something else you did today',
    maxLength: MAX_DONE_ACTION_LENGTH,
    describedBy: `${idPrefix}done-today-hint`,
    onAdd(text) {
      change(() => doneActions.add(shownValue().id, text));
    },
  });
  count.before(form.element);
  // Set by show(), before anything here can be used.
  let value: Value | null = null;
  const shownValue = (): Value => value!;

  function change(action: () => void): void {
    action();
    render();
    onChange();
  }

  function render(): void {
    const { id } = shownValue();
    const done = doneActions.forDay(doneActions.today(), id);
    const full = done.length >= MAX_DONE_ACTIONS;
    suggestions.replaceChildren(
      ...dailyActions(shownValue(), doneActions.today()).map((action) => {
        const item = document.createElement('li');
        const toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = 'done-toggle';
        const isDone = done.includes(action);
        toggle.setAttribute('aria-pressed', String(isDone));
        toggle.setAttribute('aria-label', `Done today: ${action}`);
        toggle.innerHTML = '<span aria-hidden="true">✓</span>';
        // A full day can still take one off, but cannot take another on.
        toggle.disabled = full && !isDone;
        toggle.addEventListener('click', () =>
          change(() => (isDone ? doneActions.remove(id, action) : doneActions.add(id, action))),
        );
        const text = document.createElement('span');
        text.textContent = action;
        item.append(toggle, text);
        return item;
      }),
    );
    list.replaceChildren(
      ...done.map((action) => {
        const item = document.createElement('li');
        const text = document.createElement('span');
        text.textContent = action;
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'text-button';
        remove.textContent = 'Remove';
        remove.setAttribute('aria-label', `Remove: ${action}`);
        remove.addEventListener('click', () => change(() => doneActions.remove(id, action)));
        item.append(text, remove);
        return item;
      }),
    );
    form.setFull(full);
    count.textContent = `${done.length} of ${MAX_DONE_ACTIONS} actions today${full ? '. Remove one to add another.' : ''}`;
  }

  return {
    element,
    /** Shows today's suggestions and actions for a value, by the device's date; null hides them. */
    show(shown: Value | null): void {
      value = shown;
      element.hidden = shown === null;
      form.clear();
      if (shown) render();
    },
  };
}
