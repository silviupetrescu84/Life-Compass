import { createIconButton, labelIconButton } from '../../shared/components/IconButton';
import { COMPARE_ICON } from '../../shared/components/icons';
import type { Value } from '../values/values.types';

export interface ComparePickerOptions {
  /** Opens the comparison of two values, in the order they were chosen. */
  readonly onCompare: (first: Value, second: Value) => void;
}

// Compare buttons for the value cards: the first one pressed picks a value, and a notice asks for a second;
// pressing another value's button then compares the two. Pressing the first again, or Cancel, stops.
export function createComparePicker({ onCompare }: ComparePickerOptions) {
  const notice = document.createElement('div');
  notice.className = 'compare-notice';
  notice.hidden = true;
  notice.innerHTML = '<p role="status"></p><button type="button" class="text-button">Cancel</button>';
  const status = notice.querySelector('p')!;
  const buttons = new Map<Value, HTMLButtonElement>();
  /** The value picked first, waiting for a second. */
  let first: Value | null = null;

  /** Shows whether the value is the one picked, and what pressing its button will do. */
  function render(value: Value, button: HTMLButtonElement): void {
    button.setAttribute('aria-pressed', String(value === first));
    let label = `Compare ${value.name} with another value`;
    if (value === first) label = `Stop comparing ${value.name}`;
    else if (first) label = `Compare ${value.name} with ${first.name}`;
    labelIconButton(button, label);
  }

  function update(): void {
    for (const [value, button] of buttons) render(value, button);
    notice.hidden = first === null;
    status.textContent = first ? `Choose another value to compare with ${first.name}.` : '';
  }

  function choose(value: Value): void {
    if (first === null || value === first) {
      first = first ? null : value;
      update();
      return;
    }
    const picked = first;
    first = null;
    update();
    onCompare(picked, value);
  }

  function cancel(): void {
    first = null;
    update();
  }
  notice.querySelector('button')!.addEventListener('click', cancel);

  return {
    /** Says which value is picked and asks for another; it belongs near the compare buttons. */
    notice,
    /** The compare button for a value's card. */
    buttonFor(value: Value): HTMLButtonElement {
      const button = createIconButton({
        className: 'compare-button',
        icon: COMPARE_ICON,
        label: '',
        onClick: () => choose(value),
      });
      buttons.set(value, button);
      render(value, button);
      return button;
    },
    /** Stops waiting for a second value, such as when choosing values starts again. */
    cancel,
  };
}
