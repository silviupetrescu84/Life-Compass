import { formatList } from '../../shared/text';
import type { Value } from '../values/values.types';
import { careersFor, careersNote, MIN_SHARED_VALUES, type CareerMatch } from './careers';

/** How many careers show before the rest are asked for. */
export const CAREERS_SHOWN = 5;

function careerItem({ career, shared }: CareerMatch): HTMLLIElement {
  const item = document.createElement('li');
  item.className = 'career';
  item.innerHTML = `<p class="career__field"></p><h3></h3><p class="career__description"></p><p class="career__shared"></p>`;
  item.querySelector('.career__field')!.textContent = career.field;
  item.querySelector('h3')!.textContent = career.title;
  item.querySelector('.career__description')!.textContent = career.description;
  item.querySelector('.career__shared')!.textContent = `Your values: ${formatList(shared.map((value) => value.name))}`;
  return item;
}

// Careers linked to someone's values, those sharing the most of them first. A few show at first; the rest
// can be shown too.
export function createCareerSuggestions() {
  const element = document.createElement('section');
  element.className = 'career-suggestions';
  element.setAttribute('aria-labelledby', 'career-suggestions-title');
  element.innerHTML = `
    <h2 id="career-suggestions-title">Careers that fit your values</h2>
    <p class="career-suggestions__intro"></p>
    <ol id="career-list" class="career-list"></ol>
    <button type="button" class="text-button career-more" aria-controls="career-list" aria-expanded="false"></button>
    <p class="career-suggestions__note"></p>
  `;
  const intro = element.querySelector('.career-suggestions__intro')!;
  const list = element.querySelector<HTMLOListElement>('.career-list')!;
  const more = element.querySelector<HTMLButtonElement>('.career-more')!;
  element.querySelector('.career-suggestions__note')!.textContent = careersNote;
  let matches: readonly CareerMatch[] = [];
  let expanded = false;

  function render(): void {
    intro.textContent =
      matches.length === 0
        ? `None of the careers here share at least ${MIN_SHARED_VALUES} of your values yet.`
        : `Ideas to explore, each sharing at least ${MIN_SHARED_VALUES} of your values, those sharing the most first.`;
    list.replaceChildren(...(expanded ? matches : matches.slice(0, CAREERS_SHOWN)).map(careerItem));
    more.hidden = matches.length <= CAREERS_SHOWN;
    more.textContent = expanded ? 'Show fewer careers' : `Show all ${matches.length} careers`;
    more.setAttribute('aria-expanded', String(expanded));
  }
  more.addEventListener('click', () => {
    expanded = !expanded;
    render();
  });

  return {
    element,
    /** Shows the careers linked to these values, the first few of them. */
    show(values: readonly Value[]): void {
      matches = careersFor(values);
      expanded = false;
      render();
    },
  };
}
