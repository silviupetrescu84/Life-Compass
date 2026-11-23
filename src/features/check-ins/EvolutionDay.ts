import { formatDay } from '../../shared/days';
import type { DoneActions } from '../values/done-actions';
import type { Value } from '../values/values.types';
import { AREA_LABELS, AREAS, type CheckIns } from './check-ins';

// How a value was lived on one day: its rating in each area checked in, and the actions done for it. It is
// a record, so nothing here can be changed; today's actions are changed on My values.
export function createEvolutionDay(checkIns: CheckIns, doneActions: DoneActions) {
  const element = document.createElement('section');
  element.className = 'evolution-day';
  element.setAttribute('aria-labelledby', 'evolution-day-title');
  element.hidden = true;
  element.innerHTML = `
    <h2 id="evolution-day-title" tabindex="-1"></h2>
    <ul class="evolution-day__ratings"></ul>
    <h3>What you did</h3>
    <ul class="evolution-day__actions"></ul>
    <p class="evolution-day__none"></p>
  `;
  const title = element.querySelector('h2')!;
  const ratings = element.querySelector<HTMLUListElement>('.evolution-day__ratings')!;
  const actions = element.querySelector<HTMLUListElement>('.evolution-day__actions')!;
  const none = element.querySelector<HTMLElement>('.evolution-day__none')!;
  const item = (text: string) => {
    const entry = document.createElement('li');
    entry.textContent = text;
    return entry;
  };

  return {
    element,
    /** Shows a value's day and moves focus to it, so screen readers read it out. */
    show(value: Value, day: string): void {
      title.textContent = `${value.name} on ${formatDay(day)}`;
      ratings.replaceChildren(
        ...AREAS.flatMap((area) => {
          const rating = checkIns.history(value.id, area).get(day);
          return rating === undefined ? [] : [item(`${AREA_LABELS[area]}: ${rating} out of 5`)];
        }),
      );
      const done = doneActions.forDay(day, value.id);
      actions.replaceChildren(...done.map(item));
      none.textContent = done.length === 0 ? `No actions recorded for ${value.name} that day.` : '';
      element.hidden = false;
      title.focus({ preventScroll: true });
      element.scrollIntoView({ block: 'nearest' });
    },
    hide(): void {
      element.hidden = true;
    },
  };
}
