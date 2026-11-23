import { createTabs } from '../../shared/components/Tabs';
import { AREA_LABELS, AREAS, type Area } from './check-ins';

export interface AreaTabsOptions {
  /** Makes element IDs unique to the screen. */
  readonly idPrefix: string;
  /** What the tabs switch, labelled by the selected area. */
  readonly panel: HTMLElement;
  readonly onSelect: (area: Area) => void;
}

/** A tab for each area of life, General first, placed just before the panel they switch. */
export function createAreaTabs({ idPrefix, panel, onSelect }: AreaTabsOptions) {
  const tabs = createTabs({
    tabs: AREAS.map((id) => ({ id, label: AREA_LABELS[id] })),
    label: 'Areas of life',
    idPrefix,
    panel,
    onSelect,
  });
  panel.before(tabs.element);
  return tabs;
}
