import { createResponsiveDrawing } from '../../shared/components/ResponsiveDrawing';
import { svgElement } from '../../shared/components/svg';
import { MAX_RATING, MIN_RATING, RATINGS } from '../../shared/ratings';
import { addDays, daysBetween, formatDay, fromDayKey } from '../../shared/days';
import type { DayRange, Evolution, EvolutionPoint } from './evolution';

const HEIGHT = 260;
const PADDING = { top: 16, right: 16, bottom: 36, left: 32 } as const;
/** A point's dot, smaller when points are close together. */
const DOT_RADIUS = 5;
const MIN_DOT_RADIUS = 1.5;
/** The most labels along the bottom, so they never crowd. */
const MAX_LABELS = 7;

const WEEKDAY = new Intl.DateTimeFormat('en-GB', { weekday: 'short' });
const DAY_MONTH = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const MONTH_YEAR = new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric' });
const RANGE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

/** A range of days as people write it, such as "15–21 November 2026". */
export function formatRange({ from, to }: DayRange): string {
  return RANGE.formatRange(fromDayKey(from), fromDayKey(to));
}

/** A point covering more than one day, which can be pressed to show those days. */
const isAveraged = (point: EvolutionPoint) => point.from !== point.to;

/** The first day of a slot on the chart. */
const slotDay = ({ range, daysPerPoint }: Evolution, index: number) => addDays(range.from, index * daysPerPoint);

/**
 * How days are labelled along the bottom, by how long the range is: weekdays for a week, days for up to
 * about three months, then months, each at the start of a month. `width` is the room a label needs.
 */
function labelStyle(rangeDays: number) {
  if (rangeDays <= 7) return { format: WEEKDAY, width: 36, byMonth: false };
  if (rangeDays <= 92) return { format: DAY_MONTH, width: 52, byMonth: false };
  return { format: MONTH_YEAR, width: 68, byMonth: true };
}

/** Which slots get a label: as many as fit the chart's width without crowding, and never more than MAX_LABELS. */
function labelSlots(evolution: Evolution, plotWidth: number): number[] {
  const slots = evolution.points.map((_, index) => index);
  const style = labelStyle(daysBetween(evolution.range.from, evolution.range.to) + 1);
  const candidates = style.byMonth
    ? slots.filter(
        (index) => index === 0 || slotDay(evolution, index).slice(0, 7) !== slotDay(evolution, index - 1).slice(0, 7),
      )
    : slots;
  const fit = Math.max(1, Math.min(MAX_LABELS, Math.floor(plotWidth / style.width)));
  const every = Math.ceil(candidates.length / fit);
  return candidates.filter((_, position) => position % every === 0);
}

/** Whole ratings as they are, averages to one decimal. */
const formatRating = (rating: number) => (Number.isInteger(rating) ? String(rating) : rating.toFixed(1));

/** What a point says, such as "Thursday 19 November: 4" or "22–23 November 2025: average 3.5 from 2 check-ins". */
function describe(point: EvolutionPoint): string {
  if (point.from === point.to) return `${formatDay(point.from)}: ${formatRating(point.rating)}`;
  const checkIns = point.count === 1 ? '1 check-in' : `${point.count} check-ins`;
  return `${formatRange(point)}: average ${formatRating(point.rating)} from ${checkIns}`;
}

export interface EvolutionChartOptions {
  /** Shows just the days an averaged point covers. */
  readonly onZoom: (range: DayRange) => void;
  /** Shows how the value was lived on the day a single-day point stands for. */
  readonly onDay: (day: string) => void;
}

// A line chart of one value's ratings: days along the bottom, ratings from 1 to 5 up the side. The line
// breaks where no day was rated. When the range is grouped, each point is the average of its days, and
// pressing it shows just those days; otherwise pressing a point shows that day. The points are one stop
// for Tab; the arrow keys move between them.
export function createEvolutionChart({ onZoom, onDay }: EvolutionChartOptions) {
  const element = document.createElement('div');
  element.className = 'evolution-chart';
  element.innerHTML = `
    <p class="evolution-caption"></p>
    <div class="evolution-stage" tabindex="-1"></div>
    <p class="evolution-empty" hidden></p>
  `;
  const caption = element.querySelector<HTMLElement>('.evolution-caption')!;
  const stage = element.querySelector<HTMLElement>('.evolution-stage')!;
  const empty = element.querySelector<HTMLElement>('.evolution-empty')!;
  let shown: Evolution = { range: { from: '', to: '' }, daysPerPoint: 1, points: [] };
  let valueName = '';
  let areaName = '';
  let markers: SVGGElement[] = [];

  /** An averaged point shows its days; a single day's point shows that day. */
  function press(point: EvolutionPoint): void {
    if (isAveraged(point)) onZoom(point);
    else onDay(point.from);
  }
  /** The point that Tab reaches; the arrow keys move it. */
  let focusIndex = Number.POSITIVE_INFINITY;

  function focusMarker(index: number): void {
    markers[focusIndex]!.setAttribute('tabindex', '-1');
    focusIndex = index;
    markers[index]!.setAttribute('tabindex', '0');
    markers[index]!.focus();
  }

  function draw(width: number): void {
    const { range, points } = shown;
    const plotWidth = width - PADDING.left - PADDING.right;
    const plotHeight = HEIGHT - PADDING.top - PADDING.bottom;
    const x = (index: number) => PADDING.left + ((index + 0.5) * plotWidth) / points.length;
    const y = (rating: number) => PADDING.top + ((MAX_RATING - rating) / (MAX_RATING - MIN_RATING)) * plotHeight;
    const svg = svgElement('svg', {
      viewBox: `0 0 ${width} ${HEIGHT}`,
      width,
      height: HEIGHT,
      class: 'evolution-svg',
      role: 'group',
      'aria-label': `${valueName}, ${areaName}, ${formatRange(range)}`,
    });
    // Gridlines, labels, and the line are drawing only; each point carries its own description.
    const drawing = svgElement('g', { 'aria-hidden': 'true' });
    for (const rating of RATINGS) {
      drawing.append(
        svgElement('line', {
          x1: PADDING.left,
          x2: width - PADDING.right,
          y1: y(rating),
          y2: y(rating),
          class: 'evolution-grid',
        }),
      );
      const label = svgElement('text', {
        x: PADDING.left - 10,
        y: y(rating),
        class: 'evolution-label evolution-label--rating',
      });
      label.textContent = String(rating);
      drawing.append(label);
    }
    const { format } = labelStyle(daysBetween(range.from, range.to) + 1);
    for (const index of labelSlots(shown, plotWidth)) {
      const label = svgElement('text', { x: x(index), y: HEIGHT - 12, class: 'evolution-label' });
      label.textContent = format.format(fromDayKey(slotDay(shown, index)));
      drawing.append(label);
    }
    // The line joins neighbouring points only, so it breaks wherever a day, or a run of days, was not rated.
    const path = points
      .map((point, index) => {
        if (!point) return '';
        return `${points[index - 1] ? 'L' : 'M'} ${x(index)} ${y(point.rating)}`;
      })
      .join(' ')
      .trim();
    drawing.append(svgElement('path', { d: path, class: 'evolution-line' }));
    svg.append(drawing);

    // Dots shrink to fit when points are close together, so they never pile up.
    const spacing = plotWidth / points.length;
    const dotRadius = Math.min(DOT_RADIUS, Math.max(MIN_DOT_RADIUS, spacing / 3));
    markers = [];
    points.forEach((point, index) => {
      if (!point) return;
      const marker = svgElement('g', {
        class: dotRadius < DOT_RADIUS ? 'evolution-point is-small' : 'evolution-point',
        transform: `translate(${x(index)} ${y(point.rating)})`,
        tabindex: -1,
      });
      const description = describe(point);
      const title = svgElement('title');
      title.textContent = description;
      marker.append(title, svgElement('circle', { r: dotRadius }));
      marker.setAttribute('role', 'button');
      marker.setAttribute('aria-label', `${description}. ${isAveraged(point) ? 'Show these days.' : 'Show this day.'}`);
      marker.addEventListener('keydown', (event) => {
        const position = markers.indexOf(marker);
        const moves: Partial<Record<string, number>> = {
          ArrowLeft: position - 1,
          ArrowUp: position - 1,
          ArrowRight: position + 1,
          ArrowDown: position + 1,
          Home: 0,
          End: markers.length - 1,
        };
        const target = moves[event.key];
        if (target !== undefined) {
          event.preventDefault();
          focusMarker(Math.min(markers.length - 1, Math.max(0, target)));
        } else if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          press(point);
        }
      });
      markers.push(marker);
      svg.append(marker);
    });
    // One point at a time can be reached with Tab: the latest, or the one last moved to.
    // A chart is drawn only when at least one day was rated, so there is always a point.
    focusIndex = Math.min(focusIndex, markers.length - 1);
    markers[focusIndex]!.setAttribute('tabindex', '0');

    // Points can be close together, so a click anywhere above a point's place on the days picks it.
    svg.addEventListener('click', (event) => {
      const slot = Math.floor((event.clientX - svg.getBoundingClientRect().left - PADDING.left) / spacing);
      const point = points[slot];
      if (point) press(point);
    });
    stage.replaceChildren(svg);
  }

  const responsive = createResponsiveDrawing(stage, draw, () => markers);

  return {
    element,
    /** Draws a value's evolution in an area, replacing what was drawn. */
    render(evolution: Evolution, name: string, area: string): void {
      shown = evolution;
      areaName = area;
      focusIndex = Number.POSITIVE_INFINITY;
      valueName = name;
      const rated = evolution.points.some((point) => point !== null);
      empty.hidden = rated;
      stage.hidden = !rated;
      empty.textContent = rated ? '' : `No ${area} check-ins for ${name} in this period.`;
      caption.textContent = !rated
        ? ''
        : evolution.daysPerPoint > 1
          ? `Each point is the average of ${evolution.daysPerPoint} days. Choose one to see those days.`
          : `Choose a point to see how you lived ${name} that day.`;
      responsive.redraw();
    },
    /** Moves focus to the chart, such as after it changes to the days of a point. */
    focus: (): void => stage.focus(),
    disconnect: responsive.disconnect,
  };
}
