// @vitest-environment happy-dom
import { expect, test, vi } from 'vitest';
import { getCompassLayout, pointOnCircle } from '../../src/features/compass/compass.layout';
import { AREAS } from '../../src/features/check-ins/check-ins';
import { CHECK_INS_STORAGE_KEY } from '../../src/shared/compass-data';
import { MAX_RATING } from '../../src/shared/ratings';
import type { KeyValueStorage } from '../../src/shared/storage';
import { rate, ratingHandle, ratingOf, SIX_VALUES } from '../support/app';
import { TODAY, useFixedToday } from '../support/clock';
import { checkInStorage, mountCheckIn, value } from '../support/compass';
import { $, $$, press, required, selectedTab, tabNamed, text } from '../support/dom';
import { useFakeLayout } from '../support/fake-layout';
import { SIX_VALUE_IDS, sixValuesAt } from '../support/fixtures';
import { blockedStorage, memoryStorage, readJson } from '../support/storage';

const layout = useFakeLayout();
useFixedToday();
const SAVED = 'Saved on this device. You can change these later.';
const savedCheckIns = (storage: KeyValueStorage) => readJson<Record<string, unknown>>(storage, CHECK_INS_STORAGE_KEY);

test('a day without a check-in starts every value at 5, and Save records it as it is', () => {
  const storage = memoryStorage();
  const { root, save, status, day, checkIns } = mountCheckIn(SIX_VALUE_IDS, storage);
  expect(selectedTab(root), 'General comes first').toBe('General');
  expect(text(root, 'h1')).toBe('How did you live your values?');
  expect(text(root, '.check-in-day')).toBe('Today, Saturday 21 November');
  expect(root.querySelector('.value-notes, textarea'), 'no notes on the check-in').toBe(null);
  expect(
    $$(root, '.compass-value').map((name) => name.tagName),
    'names are labels, not buttons',
  ).toStrictEqual(Array(6).fill('SPAN'));
  for (const name of SIX_VALUES) expect(ratingOf(root, name), name).toBe(5);
  expect(status()).toBe('General is not checked in today yet.');
  expect(storage.getItem(CHECK_INS_STORAGE_KEY)).toBe(null);

  save();
  expect(savedCheckIns(storage)).toStrictEqual({ [TODAY]: { general: sixValuesAt(5) } });
  expect(status()).toBe(SAVED);
  expect(checkIns.checkedInAreas(TODAY, SIX_VALUE_IDS)).toStrictEqual(['general']);
  expect(day(TODAY).classList.contains('is-partly-checked-in')).toBe(true);
  expect(day(TODAY).getAttribute('aria-label')).toBe('Saturday 21 November, 1 of 5 areas checked in');
});

test('each value has a rating badge that works as a 1 to 5 slider, and changes wait for Save', () => {
  const storage = memoryStorage();
  const { root, save, status, checkIns } = mountCheckIn(SIX_VALUE_IDS, storage);
  const trust = ratingHandle(root, 'Trust');
  const attributes = ['role', 'tabindex', 'aria-valuemin', 'aria-valuemax', 'aria-valuenow', 'aria-valuetext'];
  expect(attributes.map((attribute) => trust.getAttribute(attribute))).toStrictEqual([
    'slider',
    '0',
    '1',
    '5',
    '5',
    '5 out of 5',
  ]);
  const steps: [key: string, rating: number][] = [
    ['ArrowDown', 4],
    ['ArrowLeft', 3],
    ['ArrowUp', 4],
    ['Home', 1],
    ['ArrowLeft', 1],
    ['ArrowRight', 2],
    ['End', 5],
    ['ArrowUp', 5],
    ['ArrowDown', 4],
  ];
  for (const [key, rating] of steps) {
    const keydown = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    trust.dispatchEvent(keydown);
    expect(keydown.defaultPrevented, `${key} changes the rating instead of scrolling the page`).toBe(true);
    expect(ratingOf(root, 'Trust'), key).toBe(rating);
    expect(trust.getAttribute('aria-valuetext'), key).toBe(`${rating} out of 5`);
    expect(text(trust, '.compass-rating-score'), key).toBe(String(rating));
  }
  const other = new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true });
  trust.dispatchEvent(other);
  expect(other.defaultPrevented, 'other keys are left alone').toBe(false);
  expect(status()).toBe('Unsaved changes to General today.');
  expect(storage.getItem(CHECK_INS_STORAGE_KEY), 'nothing is written until Save').toBe(null);

  save();
  expect(savedCheckIns(storage)).toStrictEqual({ [TODAY]: { general: { ...sixValuesAt(5), trust: 4 } } });
  tabNamed(root, 'General').click();
  rate(root, 'Trust', 2);
  expect(status()).toBe('Unsaved changes to General today.');
  rate(root, 'Trust', 4);
  expect(status(), 'back to the saved rating').toBe(
    'General is checked in today. Still to check in: Relationships, Health, Work, and Leisure.',
  );
  expect(checkIns.unsaved()).toStrictEqual([]);

  document.body.replaceChildren();
  const reloaded = mountCheckIn(SIX_VALUE_IDS, storage);
  expect(selectedTab(reloaded.root), 'a reload starts at the first area still to check in').toBe('Relationships');
  tabNamed(reloaded.root, 'General').click();
  expect(ratingOf(reloaded.root, 'Trust'), 'a saved check-in is drawn after a reload').toBe(4);
});

test('choosing an earlier day on the calendar checks in for it; unsaved days are named until one Save', () => {
  const storage = memoryStorage();
  const { root, save, status, day } = mountCheckIn(SIX_VALUE_IDS, storage);
  day('2026-11-19').click();
  expect(text(root, '.check-in-day')).toBe('Thursday 19 November');
  expect(day('2026-11-19').getAttribute('aria-pressed')).toBe('true');
  expect(day(TODAY).getAttribute('aria-pressed')).toBe('false');
  expect(status()).toBe('General is not checked in on Thursday 19 November yet.');
  rate(root, 'Love', 2);
  day('2026-11-20').click();
  expect(ratingOf(root, 'Love'), 'each day has its own ratings').toBe(5);
  rate(root, 'Courage', 3);
  tabNamed(root, 'Work').click();
  rate(root, 'Courage', 1);
  day(TODAY).click();
  expect(status(), 'newest first').toBe(
    'Unsaved changes to General and Work on Friday 20 November; General on Thursday 19 November.',
  );

  save();
  expect(savedCheckIns(storage), 'one Save records every change and the area shown').toStrictEqual({
    '2026-11-19': { general: { ...sixValuesAt(5), love: 2 } },
    '2026-11-20': { general: { ...sixValuesAt(5), courage: 3 }, work: { ...sixValuesAt(5), courage: 1 } },
    [TODAY]: { general: sixValuesAt(5) },
  });
  day('2026-11-19').click();
  expect(selectedTab(root)).toBe('Relationships');
  expect(status()).toBe('Relationships is not checked in on Thursday 19 November yet.');
  tabNamed(root, 'General').click();
  expect(ratingOf(root, 'Love')).toBe(2);
  expect(status()).toBe(
    'General is checked in on Thursday 19 November. Still to check in: Relationships, Health, Work, and Leisure.',
  );
  expect(day('2026-11-18').classList.contains('is-partly-checked-in')).toBe(false);
});

test('choosing a day brings its name and compass into view, smoothly unless motion is reduced', () => {
  const scroll = vi.spyOn(HTMLElement.prototype, 'scrollIntoView');
  const { root, day, screen } = mountCheckIn(SIX_VALUE_IDS);
  screen.render(SIX_VALUE_IDS.map(value));
  expect(scroll, 'showing the check-in does not scroll').not.toHaveBeenCalled();
  const focused = day('2026-11-19');
  focused.focus();
  focused.click();
  expect(scroll).toHaveBeenCalledOnce();
  expect(scroll.mock.contexts[0]).toBe($(root, '.check-in-day'));
  expect(scroll).toHaveBeenLastCalledWith({ block: 'start', behavior: 'smooth' });
  expect(document.activeElement, 'focus stays on the calendar').toBe(day('2026-11-19'));

  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query) => ({ matches: query === '(prefers-reduced-motion: reduce)' }) as MediaQueryList,
  );
  day('2026-11-18').click();
  expect(scroll).toHaveBeenLastCalledWith({ block: 'start', behavior: 'auto' });
});

test('a day saved before areas counts as General, and keeps the ratings of values no longer on the compass', () => {
  const storage = memoryStorage({ [CHECK_INS_STORAGE_KEY]: JSON.stringify({ '2026-11-20': { love: 3, joy: 2 } }) });
  const { root, save, day } = mountCheckIn(SIX_VALUE_IDS, storage);
  day('2026-11-20').click();
  expect(selectedTab(root), 'General is already checked in').toBe('Relationships');
  tabNamed(root, 'General').click();
  expect(ratingOf(root, 'Love')).toBe(3);
  expect(ratingOf(root, 'Trust'), 'a value new to this day starts at 5').toBe(5);
  rate(root, 'Love', 4);
  save();
  expect(savedCheckIns(storage)).toStrictEqual({ '2026-11-20': { general: { joy: 2, ...sixValuesAt(5), love: 4 } } });
});

test('each area of life is a tab; Save checks in the one shown and moves on to the next still to do', () => {
  const storage = memoryStorage();
  const { root, save, status, day } = mountCheckIn(SIX_VALUE_IDS, storage);
  const tabs = $$(root, '[role="tab"]');
  expect($(root, '[role="tablist"]').getAttribute('aria-label')).toBe('Areas of life');
  expect(tabs.map((tab) => text(tab, '.tab__label'))).toStrictEqual([
    'General',
    'Relationships',
    'Health',
    'Work',
    'Leisure',
  ]);
  const panel = $(root, '[role="tabpanel"]');
  expect(panel.getAttribute('aria-labelledby')).toBe(tabNamed(root, 'General').id);
  expect(tabs.every((tab) => tab.getAttribute('aria-controls') === panel.id)).toBe(true);
  expect(panel.contains(ratingHandle(root, 'Love')), 'the compass is what the tabs switch').toBe(true);

  rate(root, 'Love', 2);
  tabNamed(root, 'Health').click();
  expect(panel.getAttribute('aria-labelledby')).toBe(tabNamed(root, 'Health').id);
  expect(ratingOf(root, 'Love'), 'each area has its own ratings').toBe(5);
  rate(root, 'Love', 3);
  expect(status()).toBe('Unsaved changes to General and Health today.');

  save();
  expect(savedCheckIns(storage)).toStrictEqual({
    [TODAY]: { general: { ...sixValuesAt(5), love: 2 }, health: { ...sixValuesAt(5), love: 3 } },
  });
  expect(selectedTab(root), 'on to the next area still to do').toBe('Work');
  expect(tabNamed(root, 'Health').getAttribute('aria-label')).toBe('Health, done');
  expect(tabNamed(root, 'Work').getAttribute('aria-label')).toBe('Work');
  expect(tabs.filter((tab) => tab.classList.contains('is-done')).map((tab) => text(tab, '.tab__label'))).toStrictEqual([
    'General',
    'Health',
  ]);
  expect(day(TODAY).getAttribute('aria-label')).toBe('Saturday 21 November, 2 of 5 areas checked in');
  save();
  expect(selectedTab(root)).toBe('Leisure');
  save();
  expect(selectedTab(root), 'then back round to any skipped').toBe('Relationships');
  save();
  expect(selectedTab(root), 'with every area done, it stays').toBe('Relationships');
  expect(status()).toBe(SAVED);
  tabNamed(root, 'Work').click();
  expect(status()).toBe('Every area is checked in today.');
  expect(day(TODAY).classList.contains('is-checked-in')).toBe(true);
  expect(day(TODAY).getAttribute('aria-label')).toBe('Saturday 21 November, checked in');
  day('2026-11-20').click();
  expect(selectedTab(root), 'another day starts at its first area still to do').toBe('General');
  day(TODAY).click();
  expect(selectedTab(root), 'a day with every area done shows General').toBe('General');
});

test('the arrow keys, Home, and End move between tabs, and Tab reaches only the selected one', () => {
  const { root } = mountCheckIn(SIX_VALUE_IDS);
  const tab = (name: string) => tabNamed(root, name);
  expect($$(root, '[role="tab"]').map((item) => item.tabIndex)).toStrictEqual([0, -1, -1, -1, -1]);
  const moves: [from: string, key: string, to: string][] = [
    ['General', 'ArrowRight', 'Relationships'],
    ['Relationships', 'End', 'Leisure'],
    ['Leisure', 'ArrowRight', 'General'],
    ['General', 'ArrowLeft', 'Leisure'],
    ['Leisure', 'Home', 'General'],
  ];
  for (const [from, key, to] of moves) {
    press(tab(from), key);
    expect([document.activeElement, selectedTab(root)], `${from} ${key}`).toStrictEqual([tab(to), to]);
    expect(tab(to).tabIndex).toBe(0);
  }
  const other = new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true });
  tab('General').dispatchEvent(other);
  expect([other.defaultPrevented, selectedTab(root)], 'other keys are left alone').toStrictEqual([false, 'General']);
});

test('the calendar shows a month at a time, marks today, and never goes past it', () => {
  const { root, day, screen } = mountCheckIn(SIX_VALUE_IDS);
  const title = () => text(root, '.calendar h3');
  const [previous, next] = $$<HTMLButtonElement>(root, '.calendar__step');
  expect(title()).toBe('November 2026');
  expect(text(root, '.calendar__weekdays')).toBe('MonTueWedThuFriSatSun');
  // 1 November 2026 is a Sunday, so six blank cells come before it.
  expect($$(root, '.calendar__days > span')).toHaveLength(6);
  expect($$(root, '.calendar__day')).toHaveLength(30);
  expect(day(TODAY).getAttribute('aria-current')).toBe('date');
  expect(day('2026-11-20').hasAttribute('aria-current')).toBe(false);
  expect(day('2026-11-22').disabled, 'no check-ins for days to come').toBe(true);
  expect(day(TODAY).disabled).toBe(false);
  expect(next!.disabled).toBe(true);

  previous!.click();
  expect(title()).toBe('October 2026');
  expect(next!.disabled).toBe(false);
  expect($$<HTMLButtonElement>(root, '.calendar__day').some((button) => button.disabled)).toBe(false);
  day('2026-10-31').click();
  expect(text(root, '.check-in-day')).toBe('Saturday 31 October');
  next!.click();
  expect(title()).toBe('November 2026');
  expect(day(TODAY).getAttribute('aria-pressed'), 'the chosen day stays chosen').toBe('false');

  screen.render([]);
  expect(text(root, '.check-in-day'), 'showing the check-in again returns to today').toBe(
    'Today, Saturday 21 November',
  );
  expect(day(TODAY).getAttribute('aria-pressed')).toBe('true');
});

test('storage problems are explained', () => {
  expect(mountCheckIn([], blockedStorage()).status()).toBe(
    'Storage unavailable. Your check-ins will last for this visit only.',
  );
});

test('the compass draws a ring for each rating level and a tick at each level on every axis', () => {
  const { root } = mountCheckIn(['love', 'trust']);
  const { center, circleRadius, positions } = getCompassLayout(2, layout.width);
  const circles = $$(root, '.compass-ring, .compass-level, .compass-hub').map((circle) => ({
    className: circle.getAttribute('class'),
    cx: Number(circle.getAttribute('cx')),
    cy: Number(circle.getAttribute('cy')),
    r: Number(circle.getAttribute('r')),
  }));
  // The drawing is hidden from screen readers; the rating badges, which are sliders, are not.
  expect($(root, '.compass-ring').closest('[aria-hidden="true"]')).not.toBe(null);
  for (const handle of $$(root, '.compass-rating-handle')) expect(handle.closest('[aria-hidden="true"]')).toBe(null);
  const ring = (className: string, r: number) => ({ className, cx: center.x, cy: center.y, r });
  expect(circles).toStrictEqual([
    ring('compass-ring', circleRadius),
    ...[1, 2, 3, 4].map((level) => ring('compass-level', (circleRadius * level) / MAX_RATING)),
    ring('compass-hub', 12),
  ]);

  const ticks = $$(root, '.compass-tick').map((tick) => {
    const [x1, y1, x2, y2] = ['x1', 'y1', 'x2', 'y2'].map((name) => Number(tick.getAttribute(name)));
    return { middle: { x: (x1! + x2!) / 2, y: (y1! + y2!) / 2 }, direction: Math.atan2(y2! - y1!, x2! - x1!) };
  });
  expect(ticks).toHaveLength(positions.length * MAX_RATING);
  positions.forEach(({ angle }, axis) =>
    [1, 2, 3, 4, 5].forEach((level, index) => {
      const tick = ticks[axis * MAX_RATING + index]!;
      const expected = pointOnCircle(center, (circleRadius * level) / MAX_RATING, angle);
      expect(tick.middle.x, `axis ${axis} level ${level}`).toBeCloseTo(expected.x);
      expect(tick.middle.y, `axis ${axis} level ${level}`).toBeCloseTo(expected.y);
      // Each tick crosses its axis at a right angle.
      expect(Math.abs(Math.cos(tick.direction - (angle * Math.PI) / 180))).toBeCloseTo(0);
    }),
  );
});

test("clicking the compass along a value's axis sets that value's rating, and the shape follows", () => {
  const { root, checkIns } = mountCheckIn(SIX_VALUE_IDS);
  const geometry = getCompassLayout(SIX_VALUE_IDS.length, layout.width);
  const levelPoint = (index: number, rating: number) =>
    pointOnCircle(geometry.center, (geometry.circleRadius * rating) / MAX_RATING, geometry.positions[index]!.angle);
  const corner = (index: number) => {
    const corners = required($(root, '.compass-rating-area').getAttribute('points'), 'points').split(' ');
    const [x, y] = corners[index]!.split(',').map(Number);
    return { x, y };
  };
  const badge = (index: number) => {
    const handle = $$(root, '.compass-rating-handle')[index]!;
    const match = required(/translate\(([-\d.]+) ([-\d.]+)\)/.exec(handle.getAttribute('transform') ?? ''), 'position');
    return { x: Number(match[1]), y: Number(match[2]) };
  };
  const clickAt = ({ x, y }: { x: number; y: number }) =>
    $(root, '.compass-ring').dispatchEvent(new MouseEvent('click', { clientX: x, clientY: y, bubbles: true }));
  for (const [index, name] of SIX_VALUES.entries()) {
    for (const rating of [1, 2, 3, 4, 5]) {
      clickAt(levelPoint(index, rating));
      expect(ratingOf(root, name), `${name} at level ${rating}`).toBe(rating);
      for (const actual of [corner(index), badge(index)]) {
        expect(actual.x).toBeCloseTo(levelPoint(index, rating).x);
        expect(actual.y).toBeCloseTo(levelPoint(index, rating).y);
      }
    }
  }

  const ratings = () => checkIns.ratingsFor(TODAY, 'general', SIX_VALUE_IDS);
  const before = ratings();
  clickAt(geometry.center);
  clickAt({ x: geometry.center.x, y: geometry.center.y - geometry.circleRadius * 1.5 });
  expect(ratings(), 'clicks on the hub or outside the circle change nothing').toStrictEqual(before);
});

test('resizing redraws the compass but keeps focus on the same rating badge', () => {
  const { root } = mountCheckIn(['love', 'trust']);
  ratingHandle(root, 'Trust').focus();
  layout.resize(600);
  expect(document.activeElement, 'focus follows the redrawn rating badge').toBe(ratingHandle(root, 'Trust'));
  press(ratingHandle(root, 'Trust'), 'ArrowDown');
  expect(ratingOf(root, 'Trust')).toBe(4);
});

test('after a value is changed, today needs checking in again for it, while earlier days stay checked in', () => {
  const everyArea = Object.fromEntries(AREAS.map((area) => [area, sixValuesAt(4)]));
  const storage = checkInStorage({ [TODAY]: everyArea, '2026-11-20': everyArea });
  const withIntimacy = [...SIX_VALUE_IDS.slice(0, 5), 'intimacy'];
  const { root, status, day, save } = mountCheckIn(withIntimacy, storage);
  const doneTabs = () => $$(root, '[role="tab"].is-done').map((tab) => text(tab, '.tab__label'));
  expect(doneTabs(), 'Intimacy has no rating yet in any area').toStrictEqual([]);
  expect(status()).toBe('General is not checked in today yet.');
  expect(day(TODAY).getAttribute('aria-label')).toBe('Saturday 21 November');
  expect(day('2026-11-20').getAttribute('aria-label')).toBe('Friday 20 November, checked in');
  expect(
    [ratingOf(root, 'Love'), ratingOf(root, 'Intimacy')],
    'saved ratings stay; the new value starts at 5',
  ).toStrictEqual([4, 5]);

  save();
  expect(doneTabs()).toStrictEqual(['General']);
  expect(day(TODAY).getAttribute('aria-label')).toBe('Saturday 21 November, 1 of 5 areas checked in');
});
