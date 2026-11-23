import { formatDay, fromDayKey, toDayKey } from '../../shared/days';

const MONTH_FORMAT = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' });
const WEEKDAY_FORMAT = new Intl.DateTimeFormat('en-GB', { weekday: 'short' });
// Weeks start on Monday. 5 January 2026 was a Monday, so it and the six days after name the columns.
const WEEKDAYS = Array.from({ length: 7 }, (_, index) => WEEKDAY_FORMAT.format(new Date(2026, 0, 5 + index)));

export interface CalendarOptions {
  /** Today, as a day key; later days cannot be chosen. */
  readonly today: () => string;
  /** How much of a day is checked in, such as 2 of 5 areas. */
  readonly progress: (day: string) => { readonly done: number; readonly of: number };
  readonly onSelect: (day: string) => void;
}

// A month of days to choose from: days fully checked in get a dot and days partly checked in half a
// dot, today is highlighted, and days after today are disabled. The arrows move a month at a time, but not past the current month.
export function createCalendar({ today, progress, onSelect }: CalendarOptions) {
  const element = document.createElement('section');
  element.className = 'calendar';
  element.setAttribute('aria-labelledby', 'calendar-month');
  element.innerHTML = `
    <div class="calendar__header">
      <button type="button" class="calendar__step" aria-label="Previous month">‹</button>
      <h3 id="calendar-month" aria-live="polite"></h3>
      <button type="button" class="calendar__step" aria-label="Next month">›</button>
    </div>
    <div class="calendar__weekdays" aria-hidden="true">${WEEKDAYS.map((name) => `<span>${name}</span>`).join('')}</div>
    <div class="calendar__days"></div>
  `;
  const [previous, next] = element.querySelectorAll<HTMLButtonElement>('.calendar__step');
  const title = element.querySelector('h3')!;
  const days = element.querySelector<HTMLDivElement>('.calendar__days')!;
  let selected = today();
  // The first day of the month on show.
  let month = fromDayKey(selected);
  month.setDate(1);

  function render(): void {
    const current = today();
    // Redrawing replaces the day buttons, so remember which day had focus to put it back.
    const active = document.activeElement;
    const focusedDay = active instanceof HTMLElement && days.contains(active) ? active.dataset.day : undefined;
    title.textContent = MONTH_FORMAT.format(month);
    next!.disabled = toDayKey(month) >= current.slice(0, 8) + '01';
    const buttons: HTMLElement[] = [];
    // Blank cells before the 1st line it up under its weekday.
    for (let blank = (month.getDay() + 6) % 7; blank > 0; blank--) buttons.push(document.createElement('span'));
    const date = new Date(month);
    while (date.getMonth() === month.getMonth()) {
      const day = toDayKey(date);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'calendar__day';
      button.textContent = String(date.getDate());
      button.dataset.day = day;
      const { done, of } = progress(day);
      const complete = done === of;
      button.classList.toggle('is-checked-in', complete);
      button.classList.toggle('is-partly-checked-in', done > 0 && !complete);
      const status = complete ? ', checked in' : done > 0 ? `, ${done} of ${of} areas checked in` : '';
      button.setAttribute('aria-label', `${formatDay(day)}${status}`);
      button.setAttribute('aria-pressed', String(day === selected));
      if (day === current) button.setAttribute('aria-current', 'date');
      button.disabled = day > current;
      button.addEventListener('click', () => {
        show(day);
        onSelect(day);
      });
      buttons.push(button);
      date.setDate(date.getDate() + 1);
    }
    days.replaceChildren(...buttons);
    // A focused day is always in the month redrawn: choosing a day shows its own month.
    if (focusedDay) days.querySelector<HTMLElement>(`[data-day="${focusedDay}"]`)!.focus();
  }

  function changeMonth(step: number): void {
    month = new Date(month.getFullYear(), month.getMonth() + step, 1);
    render();
  }
  previous!.addEventListener('click', () => changeMonth(-1));
  next!.addEventListener('click', () => changeMonth(1));

  /** Selects a day and shows its month. */
  function show(day: string): void {
    selected = day;
    month = fromDayKey(day);
    month.setDate(1);
    render();
  }

  render();
  return {
    element,
    show,
    /** Marks check-ins made since the calendar was last drawn. */
    refresh: render,
  };
}
