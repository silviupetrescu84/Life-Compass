import type { Value } from '../values/values.types';
import type { DoneActions } from '../values/done-actions';
import { createAreaTabs } from './AreaTabs';
import { isDayKey } from '../../shared/days';
import { AREA_LABELS, type Area, type CheckIns } from './check-ins';
import { createEvolutionChart, formatRange } from './EvolutionChart';
import { createEvolutionDay } from './EvolutionDay';
import {
  DEFAULT_PERIOD,
  evolution,
  PERIOD_LABELS,
  PERIODS,
  periodRange,
  type DayRange,
  type Period,
  type RelativePeriod,
} from './evolution';

export interface EvolutionScreenOptions {
  /** Returns to My values, with the value shown last. */
  readonly onBack: (value: Value) => void;
}

// How one value's ratings changed in an area of life over a period: General over the last 7 days at
// first, or any other area and period, including a custom one. Only saved check-ins count. Arrows either
// side of the heading step through the chosen values, keeping the area and period, to compare them.
export function createEvolutionScreen(
  checkIns: CheckIns,
  doneActions: DoneActions,
  { onBack }: EvolutionScreenOptions,
) {
  const element = document.createElement('section');
  element.className = 'evolution-screen';
  element.hidden = true;
  element.innerHTML = `
    <button type="button" class="text-button evolution-back">Back to My values</button>
    <div class="introduction compass-introduction">
      <p class="eyebrow">EVOLUTION</p>
      <div class="evolution-title">
        <button type="button" class="value-step" data-step="-1"><span aria-hidden="true">‹</span></button>
        <h1 tabindex="-1"></h1>
        <button type="button" class="value-step" data-step="1"><span aria-hidden="true">›</span></button>
      </div>
      <p class="visually-hidden evolution-announcement" role="status"></p>
      <p class="introduction__description evolution-range" aria-live="polite"></p>
    </div>
    <div class="evolution-panel">
      <div class="evolution-periods" role="group" aria-label="Period"></div>
      <form class="evolution-custom" hidden>
        <label>From <input type="date" name="from" required /></label>
        <label>To <input type="date" name="to" required /></label>
        <p class="account-error" role="alert"></p>
      </form>
    </div>
  `;
  const heading = element.querySelector('h1')!;
  const rangeLabel = element.querySelector<HTMLElement>('.evolution-range')!;
  const periods = element.querySelector<HTMLElement>('.evolution-periods')!;
  const custom = element.querySelector<HTMLFormElement>('.evolution-custom')!;
  const fromInput = custom.querySelector<HTMLInputElement>('[name="from"]')!;
  const toInput = custom.querySelector<HTMLInputElement>('[name="to"]')!;
  const error = custom.querySelector<HTMLElement>('[role="alert"]')!;
  const [previous, next] = element.querySelectorAll<HTMLButtonElement>('.value-step');
  const announcement = element.querySelector<HTMLElement>('.evolution-announcement')!;
  // Set by show(), before anything on the screen can be used.
  let value: Value | undefined;
  const shownValue = (): Value => value!;
  /** The chosen values, in compass order, that the arrows step through. */
  let values: readonly Value[] = [];
  let period: Period = DEFAULT_PERIOD;
  let area: Area = 'general';
  let range: DayRange = { from: '', to: '' };

  const day = createEvolutionDay(checkIns, doneActions);
  const chart = createEvolutionChart({
    onZoom(zoomed) {
      showCustom(zoomed);
      chart.focus();
    },
    onDay: (shown) => day.show(shownValue(), shown),
  });
  const panel = element.querySelector<HTMLElement>('.evolution-panel')!;
  panel.append(chart.element, day.element);
  // Switching area keeps the period; all time starts again from the area's own first check-in.
  const tabs = createAreaTabs({
    idPrefix: 'evolution-area',
    panel,
    onSelect(shown) {
      area = shown;
      if (period === 'custom') draw();
      else choose(period);
    },
  });

  const buttons = PERIODS.map((option) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'category-chip';
    button.textContent = PERIOD_LABELS[option];
    button.addEventListener('click', () => {
      if (option === 'custom') showCustom(range);
      else choose(option);
    });
    periods.append(button);
    return { option, button };
  });

  /** Draws the chart afresh; a day shown from the chart before is closed, since it may no longer be on it. */
  function draw(): void {
    const { id, name } = shownValue();
    day.hide();
    rangeLabel.textContent = formatRange(range);
    chart.render(evolution(checkIns.history(id, area), range), name, AREA_LABELS[area]);
  }

  function markPeriod(): void {
    for (const { option, button } of buttons) button.setAttribute('aria-pressed', String(option === period));
    custom.hidden = period !== 'custom';
  }

  function choose(option: RelativePeriod): void {
    period = option;
    const firstDay = [...checkIns.history(shownValue().id, area).keys()][0];
    range = periodRange(option, checkIns.today(), firstDay);
    markPeriod();
    draw();
  }

  /** Shows a custom range, starting from the given days. */
  function showCustom(start: DayRange): void {
    period = 'custom';
    range = start;
    fromInput.value = start.from;
    toInput.value = start.to;
    error.textContent = '';
    markPeriod();
    draw();
  }

  // A custom range changes as soon as both days are valid and in order; later days than today are not offered.
  custom.addEventListener('input', () => {
    const from = fromInput.value;
    const to = toInput.value;
    if (!isDayKey(from) || !isDayKey(to)) return;
    if (from > to) {
      error.textContent = 'Choose a start date on or before the end date.';
      return;
    }
    error.textContent = '';
    range = { from, to };
    draw();
  });
  custom.addEventListener('submit', (event) => event.preventDefault());
  element.querySelector('.evolution-back')!.addEventListener('click', () => onBack(shownValue()));

  /** The value `offset` places from the one shown, going round. */
  function valueAt(offset: number): Value {
    const index = values.findIndex(({ id }) => id === shownValue().id);
    return values[(index + offset + values.length) % values.length]!;
  }

  /** Shows a value's evolution in the area and period already chosen. */
  function showValue(shown: Value): void {
    value = shown;
    heading.textContent = `${shown.name} over time`;
    for (const [button, offset, name] of [
      [previous!, -1, 'Previous'],
      [next!, 1, 'Next'],
    ] as const) {
      // With a single value there is nowhere to step to.
      button.hidden = values.length < 2;
      button.setAttribute('aria-label', `${name} value: ${valueAt(offset).name}`);
      button.title = button.getAttribute('aria-label')!;
    }
    if (period === 'custom') draw();
    else choose(period);
  }

  for (const [button, offset] of [
    [previous!, -1],
    [next!, 1],
  ] as const) {
    button.addEventListener('click', () => {
      showValue(valueAt(offset));
      announcement.textContent = `Showing ${shownValue().name}`;
    });
  }

  return {
    element,
    disconnect: chart.disconnect,
    /** Shows a value's evolution in General over the last 7 days; the arrows step through `chosen`. */
    show(shown: Value, chosen: readonly Value[]): void {
      values = chosen;
      area = 'general';
      period = DEFAULT_PERIOD;
      tabs.select(area);
      announcement.textContent = '';
      fromInput.max = toInput.max = checkIns.today();
      showValue(shown);
    },
  };
}
