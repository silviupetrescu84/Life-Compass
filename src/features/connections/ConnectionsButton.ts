import { createIconButton } from '../../shared/components/IconButton';
import { MAGNIFIER_ICON } from '../../shared/components/icons';
import type { Value } from '../values/values.types';

/** A magnifying glass button that opens the connections of `value`. */
export function createConnectionsButton(value: Value, onOpen: (value: Value) => void): HTMLButtonElement {
  return createIconButton({
    className: 'connections-button',
    icon: MAGNIFIER_ICON,
    label: `Explore how ${value.name} connects with other values`,
    onClick: () => onOpen(value),
  });
}
