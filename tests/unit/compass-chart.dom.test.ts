// @vitest-environment happy-dom
import { expect, test, vi } from 'vitest';
import { createCompassChart } from '../../src/features/compass/CompassChart';
import { getCompassLayout } from '../../src/features/compass/compass.layout';
import { value } from '../support/compass';
import { $, press, text } from '../support/dom';
import { useFakeLayout } from '../support/fake-layout';

const layout = useFakeLayout();

test('refreshing before the chart is drawn does nothing', () => {
  const chart = createCompassChart({ label: 'Ratings', describedBy: 'help', ratingOf: () => 3 });
  expect(() => chart.refresh()).not.toThrow();
  expect(chart.element.childElementCount).toBe(0);
  expect([chart.element.getAttribute('aria-label'), chart.element.getAttribute('aria-describedby')]).toStrictEqual([
    'Ratings',
    'help',
  ]);
});

test('a value not rated yet sits at the centre, marked "–", and its first step up is 1', () => {
  const onRate = vi.fn();
  const chart = createCompassChart({ label: 'Ratings', describedBy: 'help', ratingOf: () => undefined, onRate });
  document.body.append(chart.element);
  chart.render([value('love')]);
  const handle = $(chart.element, '.compass-rating-handle');
  const { center } = getCompassLayout(1, layout.width);
  expect(handle.getAttribute('transform')).toBe(`translate(${center.x} ${center.y})`);
  expect(text(handle, '.compass-rating-score')).toBe('–');
  expect(handle.getAttribute('aria-valuetext')).toBe('not rated yet');
  press(handle, 'ArrowUp');
  expect(onRate).toHaveBeenLastCalledWith('love', 1);
  press(handle, 'ArrowDown');
  expect(onRate, 'never below the lowest rating').toHaveBeenLastCalledWith('love', 1);
});
