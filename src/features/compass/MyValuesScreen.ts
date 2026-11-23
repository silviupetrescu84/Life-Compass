import { createAreaTabs } from '../check-ins/AreaTabs';
import type { Area, CheckIns } from '../check-ins/check-ins';
import type { DoneActions } from '../values/done-actions';
import type { ValueNotes } from '../values/values.notes';
import type { Value } from '../values/values.types';
import { createCareerSuggestions } from '../careers/CareerSuggestions';
import { createConnectionsButton } from '../connections/ConnectionsButton';
import { createAccountInvitation } from './AccountInvitation';
import { createCompassChart, formatAverage } from './CompassChart';
import { createNotesSaveBar } from './NotesSaveBar';
import { createTodayActions } from './TodayActions';
import { createValueNotesForm } from './ValueNotesForm';

const PLACEHOLDER = {
  name: 'What guides you?',
  description: 'Tap or click a value on your compass to explore its meaning and describe it in your own words.',
};

export interface MyValuesScreenOptions {
  /** Returns to the daily check-in. */
  readonly onCheckIn: () => void;
  /** Returns to choosing values. */
  readonly onExplore: () => void;
  /** Shows how a value's ratings changed over time. */
  readonly onEvolution: (value: Value) => void;
  /** Opens Values conflict, to think through two values that pull against each other. */
  readonly onConflict: () => void;
  /** Shows how a value connects with other values. */
  readonly onConnections: (value: Value) => void;
  /** Clears the values, check-ins, and notes after the user confirms starting again. */
  readonly onReset: () => void;
  /** Saves to the signed-in account; without it, the compass is kept on this device. */
  readonly saveToAccount?: () => Promise<boolean>;
  /** Offers an account to someone building their compass without one. */
  readonly onCreateAccount?: () => void;
}

// The chosen values with their overall ratings, each the average of the days it was checked in. The
// ratings follow from check-ins and cannot be changed here; each value's notes can. An open value also
// suggests a few of its actions for today, and records what was done for it today.
export function createMyValuesScreen(
  notes: ValueNotes,
  checkIns: CheckIns,
  doneActions: DoneActions,
  {
    onCheckIn,
    onExplore,
    onEvolution,
    onConflict,
    onConnections,
    onReset,
    saveToAccount,
    onCreateAccount,
  }: MyValuesScreenOptions,
) {
  const element = document.createElement('section');
  element.className = 'compass-screen';
  element.hidden = true;
  element.innerHTML = `
    <div class="introduction compass-introduction">
      <p class="eyebrow">LET WHAT MATTERS GUIDE YOU</p>
      <h1 tabindex="-1">My values</h1>
      <p class="introduction__description">Each rating is the average of your check-ins in the area of life shown, so it follows how you live your values day by day.</p>
    </div>
    <div class="my-values-panel">
      <p id="my-values-instructions" class="compass-instructions">Choose an area of life to see its averages. Choose a value's name to read its meaning, note what you did for it today, and add your own definition, reflection, and principles.</p>
    </div>
    <section class="compass-detail" aria-labelledby="compass-detail-title"><div role="status" aria-live="polite" aria-atomic="true"><h2 id="compass-detail-title"></h2><p></p></div><button type="button" class="secondary-button evolution-button" hidden>See evolution</button></section>
    <p class="compass-reflection">Your values are directions, not destinations. You can return and change them as you grow.</p>
    <div class="compass-actions"><button class="primary-button check-in-button" type="button">Check in</button><button class="secondary-button conflict-button" type="button">Values conflict</button><button class="text-button explore-button" type="button">Explore my values</button><button class="text-button restart-button" type="button" aria-expanded="false" aria-controls="restart-confirmation">Start again</button></div>
    <section id="restart-confirmation" class="restart-confirmation" aria-labelledby="restart-title" hidden>
      <h2 id="restart-title">Start again?</h2><p>This will clear your selected values, your check-ins, the actions you did, definitions, reflections, principles, answers to questions, and values conflicts, and your saved compass ${saveToAccount ? 'from your account' : 'on this device'}. You can then explore with a fresh start.</p>
      <div class="compass-actions"><button class="primary-button cancel-restart" type="button">Keep my values</button><button class="text-button confirm-restart" type="button">Clear my values</button></div>
    </section>
  `;
  const detail = element.querySelector<HTMLElement>('.compass-detail')!;
  // Careers show while no value is open, before the invitation to open one.
  const careerSuggestions = createCareerSuggestions();
  detail.before(careerSuggestions.element);
  const detailName = detail.querySelector('h2')!;
  const detailDescription = detail.querySelector('p')!;
  const evolutionButton = detail.querySelector<HTMLButtonElement>('.evolution-button')!;
  /** Holds the open value's connections button. */
  const connectionsSlot = document.createElement('div');
  connectionsSlot.className = 'compass-detail__connections';
  detail.prepend(connectionsSlot);
  const todayActions = createTodayActions(doneActions, () => void saveToAccount?.());
  evolutionButton.before(todayActions.element);
  const restart = element.querySelector<HTMLButtonElement>('.restart-button')!;
  const confirmation = element.querySelector<HTMLElement>('.restart-confirmation')!;
  const cancel = element.querySelector<HTMLButtonElement>('.cancel-restart')!;
  let coreValues: readonly Value[] = [];
  let openValue: Value | null = null;
  let area: Area = 'general';
  const panel = element.querySelector<HTMLElement>('.my-values-panel')!;
  createAreaTabs({
    idPrefix: 'my-values-area',
    panel,
    onSelect(shown) {
      area = shown;
      chart.refresh();
    },
  });

  const chart = createCompassChart({
    label: 'Your values compass',
    describedBy: 'my-values-instructions',
    ratingOf: (id) => checkIns.average(id, area),
    formatRating: formatAverage,
    names: { action: 'show value description and your notes', onChoose: showDetail, arrowKeysChoose: true },
  });
  const saveBar = createNotesSaveBar(notes, saveToAccount);
  const notesForm = createValueNotesForm(notes, () => saveBar.refresh());
  panel.append(chart.element);
  detail.append(notesForm.element);
  detail.after(saveBar.element);
  if (onCreateAccount) saveBar.element.after(createAccountInvitation(onCreateAccount));

  function closeConfirmation(): void {
    confirmation.hidden = true;
    restart.setAttribute('aria-expanded', 'false');
  }
  /** The action, after closing the Start again confirmation, since it leaves the screen. */
  function leaveWith<Args extends unknown[]>(action: (...args: Args) => void): (...args: Args) => void {
    return (...args) => {
      closeConfirmation();
      action(...args);
    };
  }
  element.querySelector('.check-in-button')!.addEventListener('click', leaveWith(onCheckIn));
  element.querySelector('.explore-button')!.addEventListener('click', leaveWith(onExplore));
  element.querySelector('.conflict-button')!.addEventListener('click', leaveWith(onConflict));
  // The button is shown only while a value is open.
  evolutionButton.addEventListener(
    'click',
    leaveWith(() => onEvolution(openValue!)),
  );
  restart.addEventListener('click', () => {
    confirmation.hidden = false;
    restart.setAttribute('aria-expanded', 'true');
    cancel.focus();
  });
  cancel.addEventListener('click', () => {
    closeConfirmation();
    restart.focus();
  });
  confirmation.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closeConfirmation();
      restart.focus();
    }
  });
  element.querySelector('.confirm-restart')!.addEventListener('click', () => {
    closeConfirmation();
    showDetail(null);
    onReset();
  });

  function showDetail(value: Value | null): void {
    // What the Save status says, such as "Saved", was about the value shown before, so it goes with it.
    if (value?.id !== openValue?.id) saveBar.refresh();
    openValue = value;
    chart.setSelected(value ? [value.id] : []);
    detailName.textContent = (value ?? PLACEHOLDER).name;
    detailDescription.textContent = (value ?? PLACEHOLDER).description;
    careerSuggestions.element.hidden = value !== null;
    connectionsSlot.replaceChildren(...(value ? [createConnectionsButton(value, leaveWith(onConnections))] : []));
    evolutionButton.hidden = value === null;
    todayActions.show(value);
    notesForm.show(value);
  }
  showDetail(null);

  return {
    element,
    disconnect: chart.disconnect,
    /** Shows these values with their current averages, keeping the open value if it is still among them. */
    render(selectedValues: readonly Value[], open: Value | null = openValue): void {
      coreValues = selectedValues;
      chart.render(coreValues);
      careerSuggestions.show(coreValues);
      showDetail(coreValues.find((value) => value.id === open?.id) ?? null);
      saveBar.refresh();
      closeConfirmation();
    },
  };
}
