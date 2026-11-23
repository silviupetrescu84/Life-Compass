import { EYE_ICON, EYE_OFF_ICON } from './icons';

/**
 * Adds a button at the right of a password field that shows the password and, pressed again, hides it.
 * The field is wrapped so the button can sit inside its edge.
 */
export function addPasswordToggle(input: HTMLInputElement) {
  const field = document.createElement('div');
  field.className = 'password-field';
  input.replaceWith(field);
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'password-toggle';
  button.setAttribute('aria-controls', input.id);
  field.append(input, button);

  function setVisible(visible: boolean): void {
    input.type = visible ? 'text' : 'password';
    const action = visible ? 'Hide password' : 'Show password';
    button.setAttribute('aria-label', action);
    button.title = action;
    button.innerHTML = visible ? EYE_OFF_ICON : EYE_ICON;
  }
  button.addEventListener('click', () => setVisible(input.type === 'password'));
  setVisible(false);

  return {
    /** Hides the password, such as before the form is sent, so browsers still offer to save it. */
    hide: (): void => setVisible(false),
  };
}
