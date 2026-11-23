export interface Tab<Id extends string> {
  readonly id: Id;
  readonly label: string;
}

export interface TabsOptions<Id extends string> {
  readonly tabs: readonly Tab<Id>[];
  /** The accessible name of the row of tabs. */
  readonly label: string;
  /** Makes element IDs unique when a page has more than one row of tabs. */
  readonly idPrefix: string;
  /** The element the tabs switch, labelled by the selected tab. */
  readonly panel: HTMLElement;
  readonly onSelect: (id: Id) => void;
}

// A row of tabs, following the usual pattern: one is selected, Tab reaches only that one, and the arrow
// keys, Home, and End move between them, selecting as they go. A tab can be marked done with a tick.
export function createTabs<Id extends string>({ tabs, label, idPrefix, panel, onSelect }: TabsOptions<Id>) {
  const element = document.createElement('div');
  element.className = 'tabs';
  element.setAttribute('role', 'tablist');
  element.setAttribute('aria-label', label);
  panel.id = `${idPrefix}-panel`;
  panel.setAttribute('role', 'tabpanel');

  const buttons = tabs.map(({ id, label: name }, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tab';
    button.id = `${idPrefix}-${id}`;
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-controls', panel.id);
    button.innerHTML = '<span class="tab__label"></span><span class="tab__done" aria-hidden="true">✓</span>';
    button.querySelector('.tab__label')!.textContent = name;
    button.addEventListener('click', () => choose(id));
    button.addEventListener('keydown', (event) => {
      const moves: Partial<Record<string, number>> = {
        ArrowLeft: (index - 1 + tabs.length) % tabs.length,
        ArrowRight: (index + 1) % tabs.length,
        Home: 0,
        End: tabs.length - 1,
      };
      const target = moves[event.key];
      if (target === undefined) return;
      event.preventDefault();
      choose(tabs[target]!.id);
      buttons[target]!.focus();
    });
    element.append(button);
    return button;
  });

  function select(id: Id): void {
    tabs.forEach((tab, index) => {
      const isSelected = tab.id === id;
      buttons[index]!.setAttribute('aria-selected', String(isSelected));
      buttons[index]!.tabIndex = isSelected ? 0 : -1;
      if (isSelected) panel.setAttribute('aria-labelledby', buttons[index]!.id);
    });
  }

  function choose(id: Id): void {
    select(id);
    onSelect(id);
  }

  select(tabs[0]!.id);
  return {
    element,
    /** Selects a tab without reporting it, such as when the screen chooses the tab itself. */
    select,
    /** Marks which tabs are done, such as areas already checked in; a screen reader hears "done". */
    markDone(done: (id: Id) => boolean): void {
      tabs.forEach((tab, index) => {
        const button = buttons[index]!;
        const isDone = done(tab.id);
        button.classList.toggle('is-done', isDone);
        button.setAttribute('aria-label', isDone ? `${tab.label}, done` : tab.label);
      });
    },
  };
}

export type Tabs<Id extends string> = ReturnType<typeof createTabs<Id>>;
