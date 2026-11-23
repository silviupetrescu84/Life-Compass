// @vitest-environment happy-dom
import { expect, test } from 'vitest';
import { TODAY, useFixedToday } from '../support/clock';
import { checkInStorage, mountEvolution, mountMyValues, value } from '../support/compass';
import { $, $$, press, selectedTab, tabNamed, text, type } from '../support/dom';
import { useFakeLayout } from '../support/fake-layout';

const layout = useFakeLayout();
useFixedToday();

/** Love's saved check-ins in General: a week with gaps, plus days at both ends of the last year; and two in Health. */
const storage = () =>
  checkInStorage({
    '2025-11-22': { general: { love: 5 } },
    '2025-11-23': { general: { love: 2 } },
    '2026-11-15': { general: { love: 4 } },
    '2026-11-17': { general: { love: 2 } },
    '2026-11-18': { general: { love: 3, trust: 5 }, health: { love: 1 } },
    '2026-11-20': { general: { love: 4 } },
    [TODAY]: { general: { love: 5 }, health: { love: 2 } },
  });
const label = (point: Element) => point.getAttribute('aria-label');
/** What a point says, without what pressing it does. */
const said = (point: Element) => label(point)?.replace(/\. Show (this day|these days)\.$/, '');
/** Ranges across months are written with thin spaces around the dash, such as "23 October – 21 November". */
const DASH = '\u2009–\u2009';
/** Where the chart draws the point for slot `index` of `slots` with this rating, at the fake 640px width. */
const position = (index: number, slots: number, rating: number) => ({
  x: 32 + ((index + 0.5) * 592) / slots,
  y: 16 + ((5 - rating) / 4) * 208,
});
const translate = ({ x, y }: { x: number; y: number }) => `translate(${x} ${y})`;

test("My values offers the open value's evolution", () => {
  const { root, button, calls } = mountMyValues(['love', 'trust']);
  const see = $<HTMLButtonElement>(root, '.evolution-button');
  expect(see.hidden, 'no value open yet').toBe(true);
  button('Trust').click();
  expect([see.hidden, see.textContent]).toStrictEqual([false, 'See evolution']);
  see.click();
  expect(calls.evolution).toStrictEqual(['trust']);
});

test('the evolution starts with the last 7 days: a point per rated day, joined only where days are next to each other', () => {
  const { root, range, pressedPeriod, points, labels } = mountEvolution('love', storage());
  expect(text(root, 'h1')).toBe('Love over time');
  expect(pressedPeriod()).toBe('Last 7 days');
  expect(range()).toBe('15–21 November 2026');
  expect(labels()).toStrictEqual(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
  layout.resize(320);
  expect(labels(), 'a week of weekdays fits even a narrow screen').toHaveLength(7);
  layout.resize(640);
  expect(text(root, '.evolution-caption'), 'every point is one day').toBe(
    'Choose a point to see how you lived Love that day.',
  );
  expect(points().map(said)).toStrictEqual([
    'Sunday 15 November: 4',
    'Tuesday 17 November: 2',
    'Wednesday 18 November: 3',
    'Friday 20 November: 4',
    'Saturday 21 November: 5',
  ]);
  expect(points().map((point) => point.getAttribute('transform'))).toStrictEqual(
    [
      [0, 4],
      [2, 2],
      [3, 3],
      [5, 4],
      [6, 5],
    ].map(([index, rating]) => translate(position(index!, 7, rating!))),
  );
  expect(points().every((point) => point.getAttribute('role') === 'button')).toBe(true);
  expect(label(points()[0]!), 'pressing one shows that day').toBe('Sunday 15 November: 4. Show this day.');
  expect(
    points().map((point) => point.getAttribute('tabindex')),
    'Tab reaches the latest point',
  ).toStrictEqual(['-1', '-1', '-1', '-1', '0']);
  expect($(root, '.evolution-point circle').getAttribute('r'), 'full-size dots when there is room').toBe('5');
  expect($(root, '.evolution-point title').textContent, 'a tooltip on hover').toBe('Sunday 15 November: 4');
  // Monday 16 and Thursday 19 have no check-in, so the line breaks there.
  const path = $(root, '.evolution-line').getAttribute('d') ?? '';
  expect(path.match(/[ML]/g)).toStrictEqual(['M', 'M', 'L', 'M', 'L']);
  expect($(root, '.evolution-svg').getAttribute('aria-label')).toBe('Love, General, 15–21 November 2026');
});

test('this week runs from Monday to Sunday, and the other periods end today', () => {
  const { period, range, pressedPeriod, labels, points } = mountEvolution('love', storage());
  period('This week').click();
  expect([pressedPeriod(), range()]).toStrictEqual(['This week', '16–22 November 2026']);
  expect(labels()).toStrictEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
  expect(points()).toHaveLength(4);
  const periods: [string, string][] = [
    ['Last 30 days', `23 October${DASH}21 November 2026`],
    ['Last 3 months', `22 August${DASH}21 November 2026`],
    ['Last 6 months', `22 May${DASH}21 November 2026`],
    ['Last year', `22 November 2025${DASH}21 November 2026`],
    ['All time', `22 November 2025${DASH}21 November 2026`],
  ];
  for (const [name, days] of periods) {
    period(name).click();
    expect([pressedPeriod(), range()], name).toStrictEqual([name, days]);
  }
});

/** Clicks the chart at a place along the days, at the top of the chart. */
const clickAt = (root: ParentNode, x: number) =>
  $(root, '.evolution-svg').dispatchEvent(new MouseEvent('click', { clientX: x, clientY: 20, bubbles: true }));

test('over 200 days, each point averages a run of days, and pressing one shows just those days', () => {
  const { root, period, range, pressedPeriod, points, labels } = mountEvolution('love', storage());
  period('Last year').click();
  expect(text(root, '.evolution-caption')).toBe('Each point is the average of 2 days. Choose one to see those days.');
  expect(labels(), 'the first point of every other month').toStrictEqual([
    'Nov 2025',
    'Jan 2026',
    'Mar 2026',
    'May 2026',
    'Jul 2026',
    'Sept 2026',
    'Nov 2026',
  ]);
  layout.resize(360);
  expect(labels(), 'on a narrow screen, only as many as fit').toStrictEqual([
    'Nov 2025',
    'Mar 2026',
    'Jul 2026',
    'Nov 2026',
  ]);
  layout.resize(640);
  const first = points()[0]!;
  expect([first.getAttribute('role'), first.getAttribute('tabindex')]).toStrictEqual(['button', '-1']);
  expect(label(first)).toBe('22–23 November 2025: average 3.5 from 2 check-ins. Show these days.');
  expect(first.getAttribute('transform')).toBe(translate(position(0, 183, 3.5)));
  expect(label(points()[1]!)).toBe('15–16 November 2026: average 4 from 1 check-in. Show these days.');
  expect(
    [first.classList.contains('is-small'), $(first, 'circle').getAttribute('r')],
    'dots shrink to fit',
  ).toStrictEqual([true, '1.5']);

  clickAt(root, 20);
  clickAt(root, 630);
  clickAt(root, position(1, 183, 1).x);
  expect(range(), 'left of the chart, right of it, or above a run of days without check-ins').toBe(
    `22 November 2025${DASH}21 November 2026`,
  );
  // Points sit about 3px apart, so a click anywhere above a point's place on the days picks it.
  clickAt(root, position(0, 183, 1).x + 1);
  expect([pressedPeriod(), range()]).toStrictEqual(['Custom', '22–23 November 2025']);
  expect(points().map(said)).toStrictEqual(['Saturday 22 November: 5', 'Sunday 23 November: 2']);
  expect($$<HTMLInputElement>(root, '.evolution-custom input').map((input) => input.value)).toStrictEqual([
    '2025-11-22',
    '2025-11-23',
  ]);
  expect($(root, '.evolution-custom').hidden).toBe(false);
  expect(document.activeElement, 'focus moves to the chart that changed').toBe($(root, '.evolution-stage'));

  period('Last year').click();
  // 365 days make 182 runs of 2 days and, at the end, today on its own, which shows no other days.
  const today = points().at(-1)!;
  expect([label(today), today.getAttribute('tabindex')]).toStrictEqual([
    'Saturday 21 November: 5. Show this day.',
    '0',
  ]);
  press(today, 'Enter');
  clickAt(root, position(182, 183, 1).x);
  expect(range(), 'a single day shows that day, not fewer days').toBe(`22 November 2025${DASH}21 November 2026`);
  expect(text(root, '.evolution-day h2')).toBe('Love on Saturday 21 November');
  expect(label(points().at(-2)!)).toBe('19–20 November 2026: average 4 from 1 check-in. Show these days.');
  press(today, 'ArrowLeft');
  expect(document.activeElement, 'arrow keys move between points').toBe(points().at(-2));
  expect(
    points()
      .map((point) => point.getAttribute('tabindex'))
      .filter((tabindex) => tabindex === '0'),
  ).toHaveLength(1);
  expect(points().at(-2)!.getAttribute('tabindex')).toBe('0');
  press(points().at(-2)!, 'a');
  expect(range(), 'other keys do nothing').toBe(`22 November 2025${DASH}21 November 2026`);
  press(points().at(-2)!, 'Enter');
  expect(range(), 'Enter shows those days, as Space does').toBe('19–20 November 2026');
  period('Last year').click();
  press(points().at(-1)!, 'Home');
  expect(document.activeElement).toBe(points()[0]);
  press(points()[0]!, 'ArrowUp');
  expect(document.activeElement, 'not before the first point').toBe(points()[0]);
  press(points()[0]!, 'ArrowRight');
  press(points()[1]!, 'ArrowDown');
  press(points()[2]!, 'End');
  expect(document.activeElement).toBe(points().at(-1));
  press(points().at(-1)!, 'ArrowRight');
  expect(document.activeElement, 'not past the last point').toBe(points().at(-1));
  press(points().at(-1)!, 'ArrowLeft');
  press(points().at(-2)!, ' ');
  expect(range()).toBe('19–20 November 2026');
});

test('a custom range starts from the days shown, and changes once both days are valid and in order', () => {
  const { root, period, range, pressedPeriod, points } = mountEvolution('love', storage());
  const [from, to] = $$<HTMLInputElement>(root, '.evolution-custom input');
  expect($(root, '.evolution-custom').hidden).toBe(true);
  period('Custom').click();
  expect([pressedPeriod(), range()]).toStrictEqual(['Custom', '15–21 November 2026']);
  expect([from!.value, to!.value, from!.max, to!.max]).toStrictEqual(['2026-11-15', TODAY, TODAY, TODAY]);

  type(from!, '2026-11-18');
  expect(range()).toBe('18–21 November 2026');
  expect(points()).toHaveLength(3);
  type(from!, '');
  expect(range(), 'an unfinished date changes nothing').toBe('18–21 November 2026');
  type(from!, '2026-11-25');
  expect(text(root, '.evolution-custom [role="alert"]')).toBe('Choose a start date on or before the end date.');
  expect(range()).toBe('18–21 November 2026');
  type(from!, '2026-11-20');
  expect(text(root, '.evolution-custom [role="alert"]')).toBe('');
  expect(range()).toBe('20–21 November 2026');
  const submit = new Event('submit', { cancelable: true });
  $(root, '.evolution-custom').dispatchEvent(submit);
  expect(submit.defaultPrevented, 'pressing Enter in a date does not reload the page').toBe(true);
  period('Last 7 days').click();
  expect($(root, '.evolution-custom').hidden).toBe(true);
});

test('only saved check-ins count; a period without any says so', () => {
  const { root, checkIns, screen, period, points } = mountEvolution('love', storage());
  checkIns.edit(TODAY, 'general', { love: 1 });
  checkIns.edit('2026-11-16', 'general', { love: 1 });
  screen.show(value('love'), [value('love')]);
  expect(points().map(said)).toContain('Saturday 21 November: 5');
  expect(points()).toHaveLength(5);

  period('Custom').click();
  type($$<HTMLInputElement>(root, '.evolution-custom input')[0]!, '2026-11-19');
  type($$<HTMLInputElement>(root, '.evolution-custom input')[1]!, '2026-11-19');
  expect(text(root, '.evolution-empty')).toBe('No General check-ins for Love in this period.');
  expect([$(root, '.evolution-empty').hidden, $(root, '.evolution-stage').hidden]).toStrictEqual([false, true]);

  const never = mountEvolution('courage', storage());
  never.period('All time').click();
  expect(never.range(), 'all time starts today when nothing was rated').toBe('21 November 2026');
  expect(text(never.root, '.evolution-empty')).toBe('No General check-ins for Courage in this period.');
});

test("the area tabs switch the chart, keeping the period; all time starts at the area's first check-in", () => {
  const { root, period, range, pressedPeriod, points } = mountEvolution('love', storage());
  expect(selectedTab(root)).toBe('General');
  expect($(root, '[role="tabpanel"]').contains($(root, '.evolution-chart')), 'the tabs switch the chart').toBe(true);
  tabNamed(root, 'Health').click();
  expect([pressedPeriod(), range()]).toStrictEqual(['Last 7 days', '15–21 November 2026']);
  expect(points().map(said)).toStrictEqual(['Wednesday 18 November: 1', 'Saturday 21 November: 2']);
  expect($(root, '.evolution-svg').getAttribute('aria-label')).toBe('Love, Health, 15–21 November 2026');
  period('All time').click();
  expect(range(), 'from the first Health check-in').toBe('18–21 November 2026');
  tabNamed(root, 'General').click();
  expect(range(), 'from the first General one').toBe(`22 November 2025${DASH}21 November 2026`);
  period('Custom').click();
  tabNamed(root, 'Work').click();
  expect([pressedPeriod(), range()], 'a custom range stays as it is').toStrictEqual([
    'Custom',
    `22 November 2025${DASH}21 November 2026`,
  ]);
  expect(text(root, '.evolution-empty')).toBe('No Work check-ins for Love in this period.');
});

test('showing a value from My values starts again from General over the last 7 days', () => {
  const { root, screen, period, pressedPeriod, heading } = mountEvolution('love', storage());
  period('Last year').click();
  tabNamed(root, 'Health').click();
  screen.show(value('trust'), [value('love'), value('trust')]);
  expect([heading(), pressedPeriod(), selectedTab(root)]).toStrictEqual(['Trust over time', 'Last 7 days', 'General']);
});

test('the arrows step through the chosen values, keeping the area and period, and go round', () => {
  const { root, period, pressedPeriod, range, heading, step, points, calls } = mountEvolution('love', storage());
  const labels = () =>
    [step('Previous'), step('Next')].map((button) => [button.getAttribute('aria-label'), button.title]);
  const announcement = () => text(root, '.evolution-announcement');
  expect(labels()).toStrictEqual([
    ['Previous value: Courage', 'Previous value: Courage'],
    ['Next value: Trust', 'Next value: Trust'],
  ]);
  expect([step('Previous').hidden, step('Next').hidden, announcement()]).toStrictEqual([false, false, '']);
  expect($(root, '.evolution-announcement').getAttribute('role')).toBe('status');

  tabNamed(root, 'Health').click();
  period('Last 30 days').click();
  step('Next').click();
  expect([heading(), selectedTab(root), pressedPeriod(), announcement()]).toStrictEqual([
    'Trust over time',
    'Health',
    'Last 30 days',
    'Showing Trust',
  ]);
  expect(text(root, '.evolution-empty')).toBe('No Health check-ins for Trust in this period.');
  expect(labels().map(([name]) => name)).toStrictEqual(['Previous value: Love', 'Next value: Kindness']);

  tabNamed(root, 'General').click();
  period('All time').click();
  expect(range(), "all time starts at Trust's own first check-in").toBe('18–21 November 2026');
  step('Previous').click();
  expect([heading(), range()], "and at Love's, stepping back").toStrictEqual([
    'Love over time',
    `22 November 2025${DASH}21 November 2026`,
  ]);
  step('Previous').click();
  expect(heading(), 'round from the first value to the last').toBe('Courage over time');
  step('Next').click();
  expect(heading()).toBe('Love over time');

  period('Custom').click();
  type($$<HTMLInputElement>(root, '.evolution-custom input')[0]!, '2026-11-17');
  step('Next').click();
  expect([heading(), pressedPeriod(), range()], 'a custom range stays too').toStrictEqual([
    'Trust over time',
    'Custom',
    '17–21 November 2026',
  ]);
  expect(points().map(said)).toStrictEqual(['Wednesday 18 November: 5']);

  $(root, '.evolution-back').click();
  expect(calls.back, 'Back returns with the value shown').toStrictEqual(['trust']);
});

test('with a single value there are no arrows', () => {
  const { step } = mountEvolution('love', storage(), ['love']);
  expect([step('Previous').hidden, step('Next').hidden]).toStrictEqual([true, true]);
});

test('resizing redraws the chart and keeps focus on the same point', () => {
  const { period, points } = mountEvolution('love', storage());
  period('Last year').click();
  press(points().at(-1)!, 'ArrowLeft');
  layout.resize(600);
  expect(document.activeElement).toBe(points().at(-2));
  expect(points().at(-2)!.getAttribute('tabindex'), 'and it stays the one Tab reaches').toBe('0');
  expect(points().at(-2)!.getAttribute('transform')).toContain(`translate(${32 + (181.5 * 552) / 183} `);
});

test('pressing a day shows how the value was lived that day, as a record that cannot be changed', () => {
  const withActions = checkInStorage(
    {
      '2026-11-18': { general: { love: 3 }, health: { love: 1 } },
      [TODAY]: { general: { love: 5 } },
    },
    { '2026-11-18': { love: ['Called my sister', 'Cooked dinner'] } },
  );
  const { root, points, period, step } = mountEvolution('love', withActions);
  const panel = $(root, '.evolution-day');
  expect(panel.hidden).toBe(true);
  expect($(root, '[role="tabpanel"]').contains(panel)).toBe(true);

  press(points()[0]!, 'Enter');
  expect(panel.hidden).toBe(false);
  expect(text(panel, 'h2')).toBe('Love on Wednesday 18 November');
  expect(document.activeElement, 'focus moves to the day, so it is read out').toBe($(panel, 'h2'));
  expect($$(panel, '.evolution-day__ratings li').map((item) => item.textContent)).toStrictEqual([
    'General: 3 out of 5',
    'Health: 1 out of 5',
  ]);
  expect(text(panel, 'h3')).toBe('What you did');
  expect($$(panel, '.evolution-day__actions li').map((item) => item.textContent)).toStrictEqual([
    'Called my sister',
    'Cooked dinner',
  ]);
  expect(text(panel, '.evolution-day__none')).toBe('');
  expect(panel.querySelector('button, input'), 'nothing to change').toBe(null);

  clickAt(root, position(6, 7, 5).x);
  expect(text(panel, 'h2')).toBe('Love on Saturday 21 November');
  expect($$(panel, '.evolution-day__actions li')).toHaveLength(0);
  expect(text(panel, '.evolution-day__none')).toBe('No actions recorded for Love that day.');

  period('Last 30 days').click();
  expect(panel.hidden, 'a new chart closes the day').toBe(true);
  press(points()[0]!, ' ');
  step('Next').click();
  expect(panel.hidden, 'so does another value').toBe(true);
});
