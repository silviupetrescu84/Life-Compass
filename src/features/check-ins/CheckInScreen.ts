import { createAccountInvitation } from '../compass/AccountInvitation';
import { createCompassChart } from '../compass/CompassChart';
import { createSaveBar } from '../compass/SaveBar';
import type { Value } from '../values/values.types';
import { createAreaTabs } from './AreaTabs';
import { createCalendar } from './Calendar';
import { formatDay } from '../../shared/days';
import { formatList } from '../../shared/text';
import { AREA_LABELS, AREAS, type Area, type CheckIns } from './check-ins';

export interface CheckInScreenOptions {
  /** Saves to the signed-in account; without it, check-ins are kept on this device. */
  readonly saveToAccount?: () => Promise<boolean>;
  /** Offers an account to someone checking in without one. */
  readonly onCreateAccount?: () => void;
}

// The daily check-in: rate how well each value was lived on a day, today or any day before it, in each
// area of life. A new area starts every value at 5, so it can be saved as it is. Saving moves on to the
// next area still to check in that day.
export function createCheckInScreen(checkIns: CheckIns, { saveToAccount, onCreateAccount }: CheckInScreenOptions = {}) {
  const element = document.createElement('section');
  element.className = 'check-in-screen';
  element.hidden = true;
  element.innerHTML = `
    <div class="introduction compass-introduction">
      <p class="eyebrow">DAILY CHECK-IN</p>
      <h1 tabindex="-1">How did you live your values?</h1>
      <p class="introduction__description check-in-day"></p>
    </div>
    <div class="check-in-panel">
      <p id="check-in-instructions" class="compass-instructions">Check in for each area of life. Rate each value from 1 to 5: click along its line, or select its number and use the arrow keys. To check in for an earlier day, choose it on the calendar below.</p>
    </div>
    <h2 class="check-in-calendar-title">Another day</h2>
  `;
  const dayLabel = element.querySelector<HTMLElement>('.check-in-day')!;
  const panel = element.querySelector<HTMLElement>('.check-in-panel')!;
  let values: readonly Value[] = [];
  let day = checkIns.today();
  let area: Area = 'general';
  const ids = () => values.map((value) => value.id);
  /** "today", or "on Thursday 19 November". */
  const when = (shown: string) => (shown === checkIns.today() ? 'today' : `on ${formatDay(shown)}`);
  /** The areas checked in on a day, for the values shown. */
  const checkedIn = (shown: string) => checkIns.checkedInAreas(shown, ids());
  const toDo = (shown: string) => AREAS.filter((option) => !checkedIn(shown).includes(option));

  const tabs = createAreaTabs({ idPrefix: 'check-in-area', panel, onSelect: showArea });

  const chart = createCompassChart({
    label: 'Your check-in',
    describedBy: 'check-in-instructions',
    ratingOf: (id) => checkIns.ratingsFor(day, area, [id])[id],
    onRate(id, rating) {
      checkIns.edit(day, area, { ...checkIns.ratingsFor(day, area, ids()), [id]: rating });
      chart.refresh();
      saveBar.refresh();
    },
  });
  const calendar = createCalendar({
    today: checkIns.today,
    progress: (shown) => ({ done: checkedIn(shown).length, of: AREAS.length }),
    onSelect(picked) {
      showDay(picked);
      // The calendar is below the compass, so bring the day's name and compass into view. Focus stays on
      // the calendar, so keyboard users can keep moving between days.
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      dayLabel.scrollIntoView({ block: 'start', behavior: reduceMotion ? 'auto' : 'smooth' });
    },
  });
  const saveBar = createSaveBar({
    className: 'check-in-save',
    unsavedText() {
      const changes = checkIns.unsaved().map(([changed, areas]) => {
        return `${formatList(areas.map((option) => AREA_LABELS[option]))} ${when(changed)}`;
      });
      return changes.length === 0 ? '' : `Unsaved changes to ${changes.join('; ')}.`;
    },
    idleText() {
      const name = AREA_LABELS[area];
      if (!checkedIn(day).includes(area)) return `${name} is not checked in ${when(day)} yet.`;
      const remaining = toDo(day).map((option) => AREA_LABELS[option]);
      if (remaining.length === 0) return `Every area is checked in ${when(day)}.`;
      return `${name} is checked in ${when(day)}. Still to check in: ${formatList(remaining)}.`;
    },
    // Saving records the area shown even if no rating was changed, since every value starts at 5, then
    // moves on to the next area still to check in.
    save() {
      checkIns.edit(day, area, checkIns.ratingsFor(day, area, ids()));
      checkIns.save();
      calendar.refresh();
      const next = toDo(day);
      const after = next.find((option) => AREAS.indexOf(option) > AREAS.indexOf(area)) ?? next[0];
      if (after) selectArea(after);
      markDone();
    },
    isPersistenceAvailable: checkIns.isPersistenceAvailable,
    subject: 'check-ins',
    saveToAccount,
  });
  panel.append(chart.element, saveBar.element);
  element.querySelector('.check-in-calendar-title')!.after(calendar.element);
  if (onCreateAccount) calendar.element.after(createAccountInvitation(onCreateAccount));

  function markDone(): void {
    tabs.markDone((option) => checkedIn(day).includes(option));
  }

  function showArea(shown: Area): void {
    area = shown;
    chart.refresh();
    saveBar.refresh();
  }

  function selectArea(shown: Area): void {
    tabs.select(shown);
    showArea(shown);
  }

  /** Shows a day, starting at the first area still to check in, or General once all are. */
  function showDay(shown: string): void {
    day = shown;
    const date = formatDay(day);
    dayLabel.textContent = day === checkIns.today() ? `Today, ${date}` : date;
    markDone();
    selectArea(toDo(day)[0] ?? 'general');
  }

  return {
    element,
    disconnect: chart.disconnect,
    /** Shows today's check-in for these values. */
    render(next: readonly Value[]): void {
      values = next;
      day = checkIns.today();
      calendar.show(day);
      chart.render(values);
      showDay(day);
    },
  };
}
