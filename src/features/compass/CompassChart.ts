import { createResponsiveDrawing } from '../../shared/components/ResponsiveDrawing';
import { svgElement } from '../../shared/components/svg';
import { MAX_RATING, MIN_RATING, RATINGS, type Rating } from '../../shared/ratings';
import type { Value } from '../values/values.types';
import { BADGE_RADIUS, getCompassLayout, pointOnCircle, ratingAtPoint } from './compass.layout';

// Keys that change a focused rating badge, following the usual slider conventions.
const RATING_KEYS: Partial<Record<string, (rating: number) => number>> = {
  ArrowUp: (rating) => rating + 1,
  ArrowRight: (rating) => rating + 1,
  ArrowDown: (rating) => rating - 1,
  ArrowLeft: (rating) => rating - 1,
  Home: () => MIN_RATING,
  End: () => MAX_RATING,
};

/** Average ratings read to one decimal, such as "4.3". */
export const formatAverage = (rating: number): string => rating.toFixed(1);

export interface CompassChartOptions {
  /** The chart's accessible name. */
  readonly label: string;
  /** The id of the instructions that describe how to use the chart. */
  readonly describedBy: string;
  /** Where a value's rating is drawn; without one, its badge sits at the centre, marked as not rated. */
  readonly ratingOf: (id: string) => number | undefined;
  /** How a rating reads on its badge, such as "4.3". */
  readonly formatRating?: (rating: number) => string;
  /** Makes every badge a slider, and the chart clickable, to change ratings; otherwise they can only be read. */
  readonly onRate?: (id: string, rating: Rating) => void;
  /** Makes value names buttons; otherwise they are labels. */
  readonly names?: CompassNames;
}

/** What the value names on the compass do when they are buttons. */
export interface CompassNames {
  /** What choosing a name does, read after the value's name, such as "show value description and your notes". */
  readonly action: string;
  readonly onChoose: (value: Value) => void;
  /** Whether the arrow keys also choose the name they move to, as with tabs; otherwise they only move focus. */
  readonly arrowKeysChoose: boolean;
  /** Which values' names are buttons; the others are labels. Without it, every name is a button. */
  readonly canChoose?: (value: Value) => boolean;
}

interface Marker {
  readonly value: Value;
  readonly angle: number;
  readonly name: HTMLElement;
  /** Whether the name is a button, to choose the value. */
  readonly choosable: boolean;
  readonly handle: SVGGElement;
  readonly score: SVGTextElement;
  readonly spoke: SVGLineElement;
}

/**
 * The compass: one axis per value, evenly spaced, with each value's rating drawn along its axis and
 * joined into a shape. It draws once it is shown and laid out, and redraws when its width changes.
 */
export function createCompassChart({
  label,
  describedBy,
  ratingOf,
  formatRating = String,
  onRate,
  names,
}: CompassChartOptions) {
  const stage = document.createElement('div');
  stage.className = 'compass-stage';
  stage.setAttribute('role', 'group');
  stage.setAttribute('aria-label', label);
  stage.setAttribute('aria-describedby', describedBy);
  let values: readonly Value[] = [];
  let selected: ReadonlySet<string> = new Set();
  const markers: Marker[] = [];
  let updateRatings = (): void => undefined;

  function markActive(): void {
    for (const { value, name, choosable, spoke } of markers) {
      if (choosable) name.setAttribute('aria-pressed', String(selected.has(value.id)));
      spoke.classList.toggle('is-active', selected.has(value.id));
    }
  }

  function createName(value: Value): { name: HTMLElement; choosable: boolean } {
    if (!names || names.canChoose?.(value) === false) {
      const name = document.createElement('span');
      name.className = 'compass-value compass-value--label';
      name.textContent = value.name;
      return { name, choosable: false };
    }
    const name = document.createElement('button');
    name.type = 'button';
    name.className = 'compass-value';
    name.textContent = value.name;
    name.setAttribute('aria-label', `${value.name}: ${names.action}`);
    name.addEventListener('click', () => names.onChoose(value));
    // The arrow keys move between the names that are buttons, going round.
    name.addEventListener('keydown', (event) => {
      const buttons = markers.filter((marker) => marker.choosable);
      const index = buttons.findIndex((marker) => marker.value === value);
      let next = index;
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % buttons.length;
      else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp')
        next = (index - 1 + buttons.length) % buttons.length;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = buttons.length - 1;
      else return;
      event.preventDefault();
      // Names exist only once drawn, so every value has a marker.
      const target = buttons[next]!;
      target.name.focus();
      if (names.arrowKeysChoose) names.onChoose(target.value);
    });
    return { name, choosable: true };
  }

  /** The badge showing a value's rating: a slider when ratings can change, otherwise an image of the number. */
  function createHandle(value: Value): { handle: SVGGElement; score: SVGTextElement } {
    const handle = svgElement('g', { class: 'compass-rating-handle', 'aria-label': `${value.name} rating` });
    if (onRate) {
      for (const [name, attribute] of Object.entries({
        role: 'slider',
        tabindex: 0,
        'aria-valuemin': MIN_RATING,
        'aria-valuemax': MAX_RATING,
      })) {
        handle.setAttribute(name, String(attribute));
      }
      handle.addEventListener('keydown', (event) => {
        const change = RATING_KEYS[event.key];
        if (!change) return;
        event.preventDefault();
        // A value not rated yet sits at the centre, so its first step up is the lowest rating.
        const next = Math.min(MAX_RATING, Math.max(MIN_RATING, change(ratingOf(value.id) ?? 0)));
        onRate(value.id, next as Rating);
      });
    } else {
      handle.setAttribute('role', 'img');
    }
    const score = svgElement('text', { class: 'compass-rating-score' });
    handle.append(svgElement('circle', { r: BADGE_RADIUS }), score);
    return { handle, score };
  }

  function draw(width: number): void {
    const layout = getCompassLayout(values.length, width);
    const { center, circleRadius } = layout;
    stage.style.height = `${layout.height}px`;
    const svg = svgElement('svg', {
      viewBox: `0 0 ${width} ${layout.height}`,
      width,
      height: layout.height,
      role: 'group',
      'aria-label': onRate ? 'Your ratings' : 'Ratings',
      class: onRate ? 'compass-svg' : 'compass-svg compass-svg--readonly',
    });
    // Everything but the rating badges is drawing only, hidden from screen readers.
    const drawing = svgElement('g', { 'aria-hidden': 'true' });
    const centeredCircle = (r: number, className: string) =>
      svgElement('circle', { cx: center.x, cy: center.y, r, class: className });
    const levelPoint = (angle: number, level: number) =>
      pointOnCircle(center, (circleRadius * level) / MAX_RATING, angle);
    // The outer ring is the highest rating; fainter rings mark the levels below it.
    drawing.append(centeredCircle(circleRadius, 'compass-ring'));
    for (let level = 1; level < MAX_RATING; level++) {
      drawing.append(centeredCircle((circleRadius * level) / MAX_RATING, 'compass-level'));
    }
    const ratingArea = svgElement('polygon', { class: 'compass-rating-area' });
    markers.length = 0;
    svg.append(drawing);
    stage.replaceChildren(svg);

    // Moves each value's badge along its axis to its rating and keeps the shape in step.
    updateRatings = () => {
      const points = markers.map(({ value, angle, handle, score }) => {
        const rating = ratingOf(value.id);
        const point = levelPoint(angle, rating ?? 0);
        const text = rating === undefined ? 'not rated yet' : `${formatRating(rating)} out of ${MAX_RATING}`;
        handle.setAttribute('transform', `translate(${point.x} ${point.y})`);
        if (onRate) {
          handle.setAttribute('aria-valuenow', String(rating));
          handle.setAttribute('aria-valuetext', text);
        } else {
          handle.setAttribute('aria-label', `${value.name}: ${text}`);
        }
        score.textContent = rating === undefined ? '–' : formatRating(rating);
        return `${point.x},${point.y}`;
      });
      ratingArea.setAttribute('points', points.join(' '));
    };

    // Clicking the chart along a value's axis sets that value's rating.
    if (onRate) {
      svg.addEventListener('click', (event) => {
        const { left, top } = svg.getBoundingClientRect();
        const picked = ratingAtPoint(layout, { x: event.clientX - left, y: event.clientY - top }, MAX_RATING);
        if (picked) onRate(markers[picked.index]!.value.id, picked.rating as Rating);
      });
    }

    values.forEach((value, index) => {
      const position = layout.positions[index]!;
      const spoke = svgElement('line', {
        x1: center.x,
        y1: center.y,
        x2: position.point.x,
        y2: position.point.y,
        class: 'compass-spoke',
      });
      drawing.append(spoke);
      // A small tick across the axis at every level shows where the chart can be clicked.
      const across = ((position.angle + 90) * Math.PI) / 180;
      for (const level of RATINGS) {
        const { x, y } = levelPoint(position.angle, level);
        const [dx, dy] = [4 * Math.cos(across), 4 * Math.sin(across)];
        drawing.append(svgElement('line', { x1: x - dx, y1: y - dy, x2: x + dx, y2: y + dy, class: 'compass-tick' }));
      }

      const { name, choosable } = createName(value);
      name.classList.add(`compass-value--${position.placement}`);
      name.style.left = `${position.point.x}px`;
      name.style.top = `${position.point.y}px`;
      name.style.width = `${position.labelWidth}px`;
      const { handle, score } = createHandle(value);
      markers.push({ value, angle: position.angle, name, choosable, handle, score, spoke });
      stage.append(name);
    });
    markActive();
    drawing.append(
      ratingArea,
      centeredCircle(12, 'compass-hub'),
      svgElement('path', {
        d: `M ${center.x} ${center.y - 8} L ${center.x + 4} ${center.y + 5} L ${center.x} ${center.y + 2} L ${center.x - 4} ${center.y + 5} Z`,
        class: 'compass-needle',
      }),
    );
    svg.append(...markers.map(({ handle }) => handle));
    updateRatings();
  }

  // Focus returns to the same value's name or rating badge after a redraw.
  const responsive = createResponsiveDrawing(stage, draw, () => markers.flatMap(({ name, handle }) => [name, handle]));

  return {
    element: stage,
    /** Draws these values, replacing whatever was drawn. */
    render(next: readonly Value[]): void {
      values = next;
      responsive.redraw();
    },
    /** Moves the badges and shape to the current ratings. */
    refresh: (): void => updateRatings(),
    /** Marks the names and axes of the selected values, such as the one open. */
    setSelected(ids: readonly string[]): void {
      selected = new Set(ids);
      markActive();
    },
    disconnect: responsive.disconnect,
  };
}

export type CompassChart = ReturnType<typeof createCompassChart>;
