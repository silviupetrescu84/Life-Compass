import { createMainContent } from '../../shared/components/MainContent';
import { createSelectableCard } from '../../shared/components/SelectableCard';
import { persistenceNote, type KeyValueStorage } from '../../shared/storage';
import { countValues } from '../../shared/text';
import { valueCategories, values } from './values.data';
import type { Value } from './values.types';
import { CORE_VALUE_COUNT, createValuesState } from './values.state';
import { createDoneActions } from './done-actions';
import { createValueNotes, type ValueNote } from './values.notes';
import { createValueSearch } from './values.search';
import { createCheckIns, type Area } from '../check-ins/check-ins';
import { createCheckInScreen } from '../check-ins/CheckInScreen';
import { createEvolutionScreen } from '../check-ins/EvolutionScreen';
import { createMyValuesScreen } from '../compass/MyValuesScreen';
import { createValueScreen } from '../compass/ValueScreen';
import { createIconButton } from '../../shared/components/IconButton';
import { EYE_ICON } from '../../shared/components/icons';
import { createConflicts } from '../conflicts/conflicts';
import { createConflictScreen } from '../conflicts/ConflictScreen';
import { createQuizScreen } from '../quiz/QuizScreen';
import { createConnectionsButton } from '../connections/ConnectionsButton';
import { createConnectionsScreen } from '../connections/ConnectionsScreen';
import { createComparePicker } from '../compare/ComparePicker';
import { createCompareScreen } from '../compare/CompareScreen';

/**
 * A view to show, with what it needs: the evolution and a value's own screen show one value, My values can
 * open one, a comparison shows two, and connections start from one value and lead back to the view they were
 * opened from.
 */
type View =
  | { readonly name: 'explore' | 'check-in' | 'quiz' | 'conflict' }
  | { readonly name: 'my-values'; readonly open?: Value }
  | { readonly name: 'evolution' | 'value'; readonly value: Value }
  | { readonly name: 'compare'; readonly first: Value; readonly second: Value }
  | { readonly name: 'connections'; readonly value: Value; readonly back: ConnectionsOrigin };
/** The views that open connections. */
type ConnectionsOrigin =
  | { readonly name: 'explore' }
  | { readonly name: 'my-values'; readonly open: Value }
  | { readonly name: 'value'; readonly value: Value };

function backLabel(origin: ConnectionsOrigin): string {
  switch (origin.name) {
    case 'explore':
      return 'Back to choosing values';
    case 'my-values':
      return 'Back to My values';
    case 'value':
      return `Back to ${origin.value.name}`;
  }
}

function selectionGuidance(selected: number): string {
  const missing = CORE_VALUE_COUNT - selected;
  if (missing > 0) return `Add ${countValues(missing)} to continue.`;
  if (missing < 0) return `Remove ${countValues(-missing)} to continue.`;
  return 'Ready when you are.';
}

export interface ValuesScreenOptions {
  /** Where a signed-in user's compass is kept; without it, the compass is kept on this device. */
  readonly account?: {
    readonly storage: KeyValueStorage;
    readonly save: () => Promise<boolean>;
    readonly clearEntries: () => void;
  };
  /** Aborted once the screen is replaced, to stop watching its layout. */
  readonly signal?: AbortSignal;
  /** Offers an account, on the check-in and My values, to someone without one. */
  readonly onCreateAccount?: () => void;
  /** Told which view is shown each time one is, such as to mark it in the site's navigation. */
  readonly onView?: (view: ViewName) => void;
}

/** The views, by name. */
export type ViewName = View['name'];
/** The views the site's navigation opens directly, once the compass is confirmed. */
export type NavigationView = Extract<ViewName, 'check-in' | 'my-values'>;

export interface ValuesScreen {
  readonly element: HTMLElement;
  /** Saves notes and check-ins the user has edited but not yet saved, such as before they move into an account. */
  saveDrafts(): void;
  /** The values on the compass, once confirmed; none while they are still being chosen. */
  coreValues(): readonly Value[];
  /** Opens the daily check-in or My values, as the site's navigation does. */
  readonly open: (view: NavigationView) => void;
  /** A value's average rating in an area over the days it was checked in, as My values shows it. */
  readonly average: (id: string, area: Area) => number | undefined;
  /** What the person wrote about a value, as My values shows it, unsaved edits included. */
  readonly note: (id: string) => ValueNote;
}

export function createValuesScreen({
  account,
  signal,
  onCreateAccount,
  onView,
}: ValuesScreenOptions = {}): ValuesScreen {
  const state = createValuesState(account?.storage);
  const notes = createValueNotes(account?.storage);
  const checkIns = createCheckIns(account?.storage);
  const doneActions = createDoneActions(account?.storage);
  const conflicts = createConflicts(account?.storage);
  let search = '';
  let category: string | null = null;
  let exploreScroll = 0;
  const screen = createMainContent();
  const explore = document.createElement('section');
  explore.innerHTML = `
    <section class="introduction" aria-labelledby="page-title">
      <p class="eyebrow"><span aria-hidden="true">✧</span> A little reflection. A meaningful beginning.</p>
      <h1 id="page-title" tabindex="-1">What matters most to you?</h1>
      <p class="introduction__description">Explore the values that feel important to you. Choose the ones you want to bring into your life.</p>
      <div class="guidance"><span class="guidance__symbol" aria-hidden="true">↗</span><p>Explore freely. Follow what feels true to you.<br><span>Choose the ${CORE_VALUE_COUNT} values that matter most to you. You can change them later.</span></p></div>
      <button type="button" class="secondary-button quiz-button">Take the values quiz</button>
      <p class="quiz-result" role="status"></p>
    </section>
    <div class="filters">
      <label for="value-search">Search values</label>
      <input id="value-search" type="search" placeholder="Search by word or phrase" autocomplete="off" />
      <div class="category-filters" role="group" aria-label="Filter by category"></div>
    </div>
    <div class="collection-heading"><p>YOUR VALUES, YOUR DIRECTION</p><span class="results-count" role="status" aria-live="polite" aria-atomic="true"></span></div>
    <div class="values-results"></div>
    <div class="empty-state" hidden><h2>No matching values</h2><p>Try a different word or clear your filters to explore all values.</p><button type="button" class="text-button clear-filters">Clear filters</button></div>
    <footer class="page-footer">A life that feels like you begins with what you value.</footer>
  `;
  const results = explore.querySelector<HTMLDivElement>('.values-results')!;
  const quizResult = explore.querySelector<HTMLElement>('.quiz-result')!;
  const input = explore.querySelector<HTMLInputElement>('#value-search')!;
  const chips = explore.querySelector<HTMLDivElement>('.category-filters')!;
  const cards = new Map<string, ReturnType<typeof createSelectableCard>>();
  const valueSearch = createValueSearch(values);
  /** Each value's card with its buttons, hidden together by the filters. */
  const cardItems = new Map<string, HTMLElement>();
  const comparePicker = createComparePicker({ onCompare: (first, second) => show({ name: 'compare', first, second }) });
  const sections = valueCategories.map((group, index) => {
    const section = document.createElement('section');
    section.className = 'value-category';
    section.setAttribute('aria-labelledby', `category-${index}`);
    const heading = document.createElement('h2');
    heading.id = `category-${index}`;
    heading.textContent = group.name;
    const count = document.createElement('span');
    count.className = 'category-count';
    heading.append(count);
    const grid = document.createElement('div');
    grid.className = 'values-grid';
    const items = group.values.map((value) => {
      const card = createSelectableCard({
        name: value.name,
        description: value.description,
        onToggle: () => {
          state.toggle(value.id);
          void account?.save();
        },
      });
      cards.set(value.id, card);
      const item = document.createElement('div');
      item.className = 'value-card-item';
      const tools = document.createElement('div');
      tools.className = 'value-card-tools';
      tools.append(
        createIconButton({
          className: 'value-button',
          icon: EYE_ICON,
          label: `See everything about ${value.name}`,
          onClick: () => show({ name: 'value', value }),
        }),
        comparePicker.buttonFor(value),
        createConnectionsButton(value, (open) => show({ name: 'connections', value: open, back: { name: 'explore' } })),
      );
      item.append(card.element, tools);
      cardItems.set(value.id, item);
      grid.append(item);
      return { value, item };
    });
    section.append(heading, grid);
    results.append(section);
    return { section, count, grid, items };
  });

  function applyFilters(): void {
    const { matches, closeTo } = valueSearch.search(search, category);
    const reasons = new Map(matches.map(({ value, reason }) => [value.id, reason]));
    // Best matches first, in each category and among categories; with no search, that is library order.
    const rank = new Map(matches.map(({ value }, index) => [value.id, index]));
    const order = (id: string): number => rank.get(id) ?? matches.length;
    for (const [id, item] of cardItems) item.hidden = !rank.has(id);
    for (const [id, card] of cards) card.setMatch(reasons.get(id) ?? null);
    const ranked = sections
      .map((section) => ({
        ...section,
        items: [...section.items].sort((a, b) => order(a.value.id) - order(b.value.id)),
      }))
      .map((section) => ({ ...section, best: Math.min(...section.items.map(({ value }) => order(value.id))) }))
      .sort((a, b) => a.best - b.best);
    for (const { section, count, grid, items } of ranked) {
      grid.append(...items.map(({ item }) => item));
      const size = items.filter(({ value }) => rank.has(value.id)).length;
      section.hidden = size === 0;
      count.textContent = countValues(size);
    }
    results.append(...ranked.map(({ section }) => section));
    explore.querySelector('.results-count')!.textContent = closeTo
      ? `${countValues(matches.length)} close to “${closeTo}”`
      : `${countValues(matches.length)} to explore`;
    explore.querySelector<HTMLElement>('.empty-state')!.hidden = matches.length !== 0;
    for (const chip of chips.querySelectorAll('button')) {
      chip.setAttribute('aria-pressed', String(chip.dataset.category === (category ?? '')));
    }
  }
  for (const name of [null, ...valueCategories.map((group) => group.name)]) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'category-chip';
    chip.dataset.category = name ?? '';
    chip.textContent = name ?? 'All';
    chip.addEventListener('click', () => {
      category = name;
      applyFilters();
    });
    chips.append(chip);
  }
  input.addEventListener('input', () => {
    search = input.value;
    applyFilters();
  });
  explore.querySelector('.clear-filters')!.addEventListener('click', () => {
    category = null;
    search = '';
    input.value = '';
    applyFilters();
    input.focus();
  });
  applyFilters();

  const bar = document.createElement('aside');
  bar.className = 'selection-bar';
  bar.setAttribute('aria-label', 'Your selection');
  bar.innerHTML =
    '<div class="selection-bar__inner"><div><div role="status" aria-live="polite" aria-atomic="true"><p class="selection-count"></p><p id="selection-guidance" class="selection-guidance"></p></div><p class="storage-note"></p></div><button type="button" class="primary-button selection-continue" aria-describedby="selection-guidance">Continue</button></div>';
  const continueButton = bar.querySelector<HTMLButtonElement>('.selection-continue')!;
  bar.prepend(comparePicker.notice);
  const checkIn = createCheckInScreen(checkIns, {
    saveToAccount: account?.save,
    onCreateAccount,
  });
  const myValues = createMyValuesScreen(notes, checkIns, doneActions, {
    onCheckIn: () => show({ name: 'check-in' }),
    onExplore: () => show({ name: 'explore' }),
    onEvolution: (value) => show({ name: 'evolution', value }),
    onConflict: () => show({ name: 'conflict' }),
    onConnections: (value) => show({ name: 'connections', value, back: { name: 'my-values', open: value } }),
    onReset: () => {
      state.reset();
      notes.clear();
      checkIns.clear();
      doneActions.clear();
      conflicts.clear();
      comparePicker.cancel();
      quizResult.textContent = '';
      account?.clearEntries();
      void account?.save();
      search = '';
      category = null;
      input.value = '';
      exploreScroll = 0;
      applyFilters();
      show({ name: 'explore' });
    },
    saveToAccount: account?.save,
    onCreateAccount,
  });
  const evolutionScreen = createEvolutionScreen(checkIns, doneActions, {
    onBack: (open) => show({ name: 'my-values', open }),
  });
  // A finished quiz chooses its values in place of any chosen before, ready to change or continue with.
  const conflictScreen = createConflictScreen(conflicts, checkIns, {
    onBack: () => show({ name: 'my-values' }),
    saveToAccount: account?.save,
  });
  let connectionsBack: ConnectionsOrigin = { name: 'explore' };
  const connections = createConnectionsScreen({ onBack: () => show(connectionsBack) });
  const valueScreen = createValueScreen(notes, doneActions, {
    onBack: () => show({ name: 'explore' }),
    onConnections: (value) => show({ name: 'connections', value, back: { name: 'value', value } }),
    saveToAccount: account?.save,
  });
  const compareScreen = createCompareScreen(notes, doneActions, {
    onBack: () => show({ name: 'explore' }),
    saveToAccount: account?.save,
  });
  const quiz = createQuizScreen({
    onFinish(valueIds) {
      state.replace(valueIds);
      void account?.save();
      quizResult.textContent = `These ${valueIds.length} values match your quiz answers most. Change any you like, then continue.`;
      exploreScroll = 0;
      show({ name: 'explore' });
    },
    onLeave: () => show({ name: 'explore' }),
  });
  explore.querySelector('.quiz-button')!.addEventListener('click', () => {
    quizResult.textContent = '';
    show({ name: 'quiz' });
  });
  const views = {
    explore,
    'check-in': checkIn.element,
    'my-values': myValues.element,
    evolution: evolutionScreen.element,
    quiz: quiz.element,
    conflict: conflictScreen.element,
    connections: connections.element,
    value: valueScreen.element,
    compare: compareScreen.element,
  } satisfies Record<View['name'], HTMLElement>;
  // Each view is drawn once shown, since hidden screens cannot be laid out.
  function show(view: View, focus = true): void {
    if (!explore.hidden) exploreScroll = window.scrollY;
    for (const [name, element] of Object.entries(views)) element.hidden = name !== view.name;
    bar.hidden = view.name !== 'explore';
    onView?.(view.name);
    screen.classList.toggle('main-content--compass', view.name !== 'explore');
    const selectedIds = state.getSelectedIds();
    const chosen = values.filter((value) => selectedIds.has(value.id));
    switch (view.name) {
      case 'check-in':
        checkIn.render(chosen);
        break;
      case 'my-values':
        myValues.render(chosen, view.open);
        break;
      case 'evolution':
        evolutionScreen.show(view.value, chosen);
        break;
      case 'quiz':
        quiz.start();
        break;
      case 'conflict':
        conflictScreen.render(chosen);
        break;
      case 'value':
        valueScreen.show(view.value);
        break;
      case 'compare':
        compareScreen.show(view.first, view.second);
        break;
      case 'connections':
        connectionsBack = view.back;
        connections.show(view.value, backLabel(view.back));
        break;
    }
    if (focus) {
      views[view.name].querySelector('h1')?.focus({ preventScroll: true });
      window.scrollTo(0, view.name === 'explore' ? exploreScroll : 0);
    }
  }
  // The state confirms only a complete selection, even if the button were somehow enabled.
  continueButton.addEventListener('click', () => {
    if (state.confirmCoreValues()) {
      // The note about the quiz has served its purpose once the values are confirmed.
      quizResult.textContent = '';
      void account?.save();
      show({ name: 'check-in' });
    }
  });
  state.subscribe((selectedIds) => {
    for (const [id, card] of cards) card.setSelected(selectedIds.has(id));
    bar.querySelector('.selection-count')!.textContent =
      `${selectedIds.size} of ${countValues(CORE_VALUE_COUNT)} selected`;
    bar.querySelector('.selection-guidance')!.textContent = selectionGuidance(selectedIds.size);
    bar.querySelector('.storage-note')!.textContent = account
      ? 'Your choices are saved automatically.'
      : persistenceNote(state.isPersistenceAvailable(), 'choices');
    continueButton.disabled = !state.canContinue();
  });
  // Reserve the actual bar height, including wrapped mobile text and safe-area padding.
  const observer = new ResizeObserver(() => {
    if (!bar.hidden) screen.style.setProperty('--selection-bar-height', `${bar.getBoundingClientRect().height}px`);
  });
  observer.observe(bar);
  signal?.addEventListener('abort', () => {
    observer.disconnect();
    checkIn.disconnect();
    myValues.disconnect();
    evolutionScreen.disconnect();
    conflictScreen.disconnect();
  });
  screen.append(
    explore,
    checkIn.element,
    myValues.element,
    evolutionScreen.element,
    quiz.element,
    conflictScreen.element,
    connections.element,
    valueScreen.element,
    compareScreen.element,
    bar,
  );
  // Someone returning with their values chosen starts at today's check-in.
  if (state.hasCoreValues()) show({ name: 'check-in' }, false);
  return {
    element: screen,
    saveDrafts() {
      notes.save();
      checkIns.save();
    },
    coreValues() {
      const ids = state.getSelectedIds();
      return state.hasCoreValues() ? values.filter((value) => ids.has(value.id)) : [];
    },
    average: checkIns.average,
    open: (view) => show({ name: view }),
    note: notes.get,
  };
}
