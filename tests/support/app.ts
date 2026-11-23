import { createValuesScreen } from '../../src/features/values/ValuesScreen';
import type { NoteField } from '../../src/features/values/values.notes';
import type { Rating } from '../../src/shared/ratings';
import { value } from './compass';
import { $, $$, findByText, press, required, text, type } from './dom';
import { SIX_VALUE_IDS } from './fixtures';

export type AppDriver = ReturnType<typeof mountApp>;

/** Six real value names, in the order the compass draws them. */
export const SIX_VALUES = SIX_VALUE_IDS.map((id) => value(id).name);

export const noteField = (root: ParentNode, name: NoteField) => $<HTMLTextAreaElement>(root, `#value-note-${name}`);
/** A value's rating badge on the check-in, which works as a slider. */
export const ratingHandle = (root: ParentNode, valueName: string) =>
  $<SVGGElement>(root, `.compass-rating-handle[aria-label="${valueName} rating"]`);
export const ratingOf = (root: ParentNode, valueName: string) =>
  Number(ratingHandle(root, valueName).getAttribute('aria-valuenow'));
/** A value's overall rating as shown on My values, such as "4.5", or "–" before any check-in. */
export const averageOf = (root: ParentNode, valueName: string) =>
  text(root, `.compass-screen .compass-rating-handle[aria-label^="${valueName}:"] .compass-rating-score`);

/** Sets a rating the way a keyboard user would: Home for the lowest, then up one step at a time. */
export function rate(root: ParentNode, valueName: string, rating: Rating): void {
  const handle = ratingHandle(root, valueName);
  press(handle, 'Home');
  for (let step = 1; step < rating; step++) press(handle, 'ArrowUp');
}
export const noteSaveButton = (root: ParentNode) => $<HTMLButtonElement>(root, '.notes-save button');
export const checkInSaveButton = (root: ParentNode) => $<HTMLButtonElement>(root, '.check-in-save button');

/** Continue, on the selection bar, which leads from choosing values to the check-in. */
export const CONTINUE_BUTTON = '.selection-continue';

/** Clicks the named value cards on the explore screen. */
export function toggleValues(root: ParentNode, ...names: readonly string[]): void {
  for (const name of names) {
    required(findByText(root, '.values-results .value-card__name', name).parentElement, name).click();
  }
}

/** Mounts the real app in place of the page content and drives it through its UI. */
export function mountApp() {
  const screen = createValuesScreen();
  const root = screen.element;
  document.body.replaceChildren(root);
  const app = {
    root,
    text: (selector: string) => text(root, selector),
    view: () => $$(root, ':scope > :not([hidden]) h1').map((heading) => heading.textContent),
    toggle: (...names: string[]) => toggleValues(root, ...names),
    search: (query: string) => type($<HTMLInputElement>(root, '#value-search'), query),
    click: (selector: string) => $(root, selector).click(),
    continueToCheckIn: () => app.click(CONTINUE_BUTTON),
    /** To My values, as the site's navigation leads. */
    myValues: () => screen.open('my-values'),
    /** From My values back to the check-in. */
    checkIn: () => app.click('.check-in-button'),
    /** From My values to choosing values. */
    explore: () => app.click('.explore-button'),
    compassButton: (name: string) => findByText(root, 'button.compass-value', name),
    open: (name: string) => app.compassButton(name).click(),
    field: (name: NoteField) => noteField(root, name),
    /** Toggles the named values on the explore screen, then continues to today's check-in. */
    chooseCoreValues: (...names: string[]) => {
      app.toggle(...names);
      app.continueToCheckIn();
    },
    /** Opens a value on My values and enters its notes, without saving. */
    write: (valueName: string, note: Partial<Record<NoteField, string>>) => {
      app.open(valueName);
      for (const [field, text] of Object.entries(note) as [NoteField, string][]) type(app.field(field), text);
    },
    /** Saves the notes on My values. */
    save: () => noteSaveButton(root).click(),
    /** Saves the check-in shown. */
    saveCheckIn: () => checkInSaveButton(root).click(),
  };
  return app;
}
