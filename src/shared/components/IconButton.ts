export interface IconButtonOptions {
  /** Tells the button apart, such as "connections-button". */
  readonly className: string;
  /** The icon's SVG markup, from ./icons. */
  readonly icon: string;
  /** What the button does, read out and shown on hover, since the icon has no text. */
  readonly label: string;
  readonly onClick: () => void;
}

/** Names what an icon button does, both read out and shown on hover. */
export function labelIconButton(button: HTMLButtonElement, label: string): void {
  button.setAttribute('aria-label', label);
  button.title = label;
}

/** A round button showing only an icon. */
export function createIconButton({ className, icon, label, onClick }: IconButtonOptions): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `icon-button ${className}`;
  button.innerHTML = icon;
  labelIconButton(button, label);
  button.addEventListener('click', onClick);
  return button;
}
