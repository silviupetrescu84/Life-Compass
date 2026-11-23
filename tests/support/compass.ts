import { vi } from 'vitest';
import { createCheckIns, type Area } from '../../src/features/check-ins/check-ins';
import { createCheckInScreen, type CheckInScreenOptions } from '../../src/features/check-ins/CheckInScreen';
import { createEvolutionScreen } from '../../src/features/check-ins/EvolutionScreen';
import { createMyValuesScreen, type MyValuesScreenOptions } from '../../src/features/compass/MyValuesScreen';
import { createValueNotesForm } from '../../src/features/compass/ValueNotesForm';
import { valueById } from '../../src/features/values/values.data';
import { createConflicts } from '../../src/features/conflicts/conflicts';
import { createConflictScreen } from '../../src/features/conflicts/ConflictScreen';
import { createDoneActions } from '../../src/features/values/done-actions';
import { createValueNotes, type ValueNotes } from '../../src/features/values/values.notes';
import type { Value } from '../../src/features/values/values.types';
import { CHECK_INS_STORAGE_KEY, DONE_ACTIONS_STORAGE_KEY } from '../../src/shared/compass-data';
import type { KeyValueStorage } from '../../src/shared/storage';
import { $, $$, findByText, required, text } from './dom';
import { SIX_VALUE_IDS } from './fixtures';
import { memoryStorage } from './storage';

export const value = (id: string): Value => required(valueById(id), `value ${id}`);

/** Mounts My values for the given values, backed by its own notes and check-ins. */
export function mountMyValues(
  ids: readonly string[],
  storage: KeyValueStorage = memoryStorage(),
  options: Pick<MyValuesScreenOptions, 'onCreateAccount' | 'saveToAccount'> = {},
) {
  const calls = {
    checkIn: 0,
    explore: 0,
    reset: 0,
    conflict: 0,
    evolution: [] as string[],
    connections: [] as string[],
  };
  const notes = createValueNotes(storage);
  const checkIns = createCheckIns(storage);
  const doneActions = createDoneActions(storage);
  const screen = createMyValuesScreen(notes, checkIns, doneActions, {
    onCheckIn: () => calls.checkIn++,
    onExplore: () => calls.explore++,
    onEvolution: (shown) => calls.evolution.push(shown.id),
    onConflict: () => calls.conflict++,
    onConnections: (shown) => calls.connections.push(shown.id),
    onReset: () => calls.reset++,
    ...options,
  });
  document.body.append(screen.element);
  screen.element.hidden = false;
  screen.render(ids.map(value));
  const root = screen.element;
  const findButton = (name: string) =>
    $$<HTMLButtonElement>(root, 'button.compass-value').find((item) => item.textContent === name);
  return {
    screen,
    notes,
    checkIns,
    doneActions,
    root,
    calls,
    findButton,
    button: (name: string) => findByText<HTMLButtonElement>(root, 'button.compass-value', name),
    detail: () => [text(root, '.compass-detail h2'), text(root, '.compass-detail [role="status"] p')],
    pressed: () => $$(root, '.compass-value[aria-pressed="true"]').map((item) => item.textContent),
    form: $(root, '.value-notes'),
  };
}

/** Mounts the check-in screen for the given values, backed by its own check-ins. */
export function mountCheckIn(
  ids: readonly string[],
  storage: KeyValueStorage = memoryStorage(),
  options: Pick<CheckInScreenOptions, 'onCreateAccount'> = {},
) {
  const checkIns = createCheckIns(storage);
  const screen = createCheckInScreen(checkIns, options);
  document.body.append(screen.element);
  screen.element.hidden = false;
  screen.render(ids.map(value));
  const root = screen.element;
  return {
    screen,
    checkIns,
    root,
    save: () => $(root, '.check-in-save button').click(),
    status: () => text(root, '.check-in-save [role="status"]'),
    /** A day on the calendar, such as "2026-11-21". */
    day: (day: string) => $<HTMLButtonElement>(root, `.calendar__day[data-day="${day}"]`),
  };
}

/**
 * Storage holding these check-ins, by day and area, such as { '2026-11-21': { general: { love: 4 } } },
 * and actions done, by day and value, such as { '2026-11-21': { love: ['Called my sister'] } }.
 */
export const checkInStorage = (
  days: Record<string, Partial<Record<Area, Record<string, number>>>>,
  done: Record<string, Record<string, string[]>> = {},
) => memoryStorage({ [CHECK_INS_STORAGE_KEY]: JSON.stringify(days), [DONE_ACTIONS_STORAGE_KEY]: JSON.stringify(done) });

/** Mounts the evolution of one value, backed by its own check-ins; the arrows step through `chosen`. */
export function mountEvolution(
  id: string,
  storage: KeyValueStorage = memoryStorage(),
  chosen: readonly string[] = SIX_VALUE_IDS,
) {
  const calls = { back: [] as string[] };
  const checkIns = createCheckIns(storage);
  const doneActions = createDoneActions(storage);
  const screen = createEvolutionScreen(checkIns, doneActions, { onBack: (shown) => calls.back.push(shown.id) });
  document.body.append(screen.element);
  screen.element.hidden = false;
  screen.show(value(id), chosen.map(value));
  const root = screen.element;
  return {
    screen,
    checkIns,
    doneActions,
    root,
    calls,
    period: (label: string) => findByText<HTMLButtonElement>(root, '.evolution-periods button', label),
    pressedPeriod: () => text(root, '.evolution-periods [aria-pressed="true"]'),
    range: () => text(root, '.evolution-range'),
    heading: () => text(root, 'h1'),
    step: (direction: 'Previous' | 'Next') =>
      $<HTMLButtonElement>(root, `.value-step[data-step="${direction === 'Next' ? 1 : -1}"]`),
    points: () => $$<SVGGElement>(root, '.evolution-point'),
    labels: () => $$(root, '.evolution-label:not(.evolution-label--rating)').map((label) => label.textContent),
  };
}

/** Mounts Values conflict for the given values, backed by its own answers and check-ins. */
export function mountConflict(ids: readonly string[], storage: KeyValueStorage = memoryStorage()) {
  const calls = { back: 0 };
  const conflicts = createConflicts(storage);
  const checkIns = createCheckIns(storage);
  const screen = createConflictScreen(conflicts, checkIns, { onBack: () => calls.back++ });
  document.body.append(screen.element);
  screen.element.hidden = false;
  screen.render(ids.map(value));
  const root = screen.element;
  return {
    screen,
    conflicts,
    root,
    calls,
    /** A value's name on the compass, which chooses it or, chosen already, lets it go. */
    button: (name: string) => findByText<HTMLButtonElement>(root, 'button.compass-value', name),
    chosen: () => $$(root, '.compass-value[aria-pressed="true"]').map((item) => item.textContent),
    status: () => text(root, '.conflict-status'),
    form: $(root, '.conflict-form'),
    field: (name: 'difficult' | 'honor') => $<HTMLTextAreaElement>(root, `#conflict-${name}`),
    save: () => $(root, '.conflict-save button').click(),
    saveStatus: () => text(root, '.conflict-save [role="status"]'),
  };
}

/** Mounts the notes form on its own, recording each time it reports an edit. */
export function mountNotesForm(notes: ValueNotes) {
  const onEdit = vi.fn();
  const form = createValueNotesForm(notes, onEdit);
  document.body.append(form.element);
  return { form, onEdit };
}
