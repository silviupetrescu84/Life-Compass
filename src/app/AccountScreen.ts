import type { AccountSession } from '../shared/compass-data';
import { createMainContent } from '../shared/components/MainContent';
import { addPasswordToggle } from '../shared/components/PasswordToggle';
import {
  EMAIL_MAX_LENGTH,
  isValidSignupPassword,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PASSWORD_REQUIREMENTS,
} from '../shared/credentials';
import { errorMessage } from '../shared/errors';
import { NAME_MAX_LENGTH, NAME_REQUIREMENTS, toName } from '../shared/profile';
import { accountRequest } from './accounts';

export type AccountMode = 'signin' | 'signup';

export interface AccountScreenOptions {
  /** Whether the screen opens to sign in or to create an account; the user can switch. */
  readonly mode: AccountMode;
  readonly onSignIn: (session: AccountSession) => void;
  /** Returns to the values, unchanged, without signing in. */
  readonly onBack: () => void;
}

const INTRODUCTION: Record<AccountMode, string> = {
  signin:
    'Sign in to see the compass saved to your account. If your account has none yet, the one on this device moves into it.',
  signup:
    'Keep your compass safe and come back to it on any device. What you have chosen on this device moves into your new account.',
};

export function createAccountScreen({ mode, onSignIn, onBack }: AccountScreenOptions): HTMLElement {
  const screen = createMainContent('account-screen');
  screen.innerHTML = `
    <section class="account-card" aria-labelledby="account-title">
      <button type="button" class="text-button account-back">Back to my values</button>
      <h1 id="account-title" tabindex="-1"></h1>
      <p class="account-introduction"></p>
      <form class="account-form">
        <div class="account-name-field">
          <label for="account-name">Your name</label>
          <input id="account-name" type="text" autocomplete="name" maxlength="${NAME_MAX_LENGTH}" />
        </div>
        <label for="account-email">Email address</label>
        <input id="account-email" type="email" autocomplete="username" maxlength="${EMAIL_MAX_LENGTH}" required />
        <label for="account-password">Password</label>
        <input id="account-password" type="password" required maxlength="${PASSWORD_MAX_LENGTH}" />
        <p class="account-password-hint" id="account-password-hint">${PASSWORD_REQUIREMENTS}</p>
        <p class="account-error" role="alert"></p>
        <button type="submit" class="primary-button"></button>
      </form>
      <button type="button" class="text-button account-switch"></button>
    </section>
  `;

  const title = screen.querySelector('h1')!;
  const form = screen.querySelector('form')!;
  const nameField = screen.querySelector<HTMLElement>('.account-name-field')!;
  const name = screen.querySelector<HTMLInputElement>('#account-name')!;
  const email = screen.querySelector<HTMLInputElement>('#account-email')!;
  const password = screen.querySelector<HTMLInputElement>('#account-password')!;
  const hint = screen.querySelector<HTMLElement>('.account-password-hint')!;
  const message = screen.querySelector<HTMLElement>('.account-error')!;
  const submit = form.querySelector('button')!;
  const switchMode = screen.querySelector<HTMLButtonElement>('.account-switch')!;
  const back = screen.querySelector<HTMLButtonElement>('.account-back')!;
  const introduction = screen.querySelector<HTMLElement>('.account-introduction')!;
  const passwordToggle = addPasswordToggle(password);
  let creating = mode === 'signup';

  function render(): void {
    title.textContent = submit.textContent = creating ? 'Create account' : 'Sign in';
    introduction.textContent = INTRODUCTION[creating ? 'signup' : 'signin'];
    switchMode.textContent = creating ? 'Already have an account? Sign in' : 'New to Life Compass? Create an account';
    password.autocomplete = creating ? 'new-password' : 'current-password';
    password.minLength = creating ? PASSWORD_MIN_LENGTH : 1;
    hint.hidden = !creating;
    // Friends see the name, so it is asked for with a new account; signing in does not need it.
    nameField.hidden = !creating;
    name.required = creating;
    password.setAttribute('aria-describedby', creating ? hint.id : '');
  }

  switchMode.addEventListener('click', () => {
    creating = !creating;
    password.value = '';
    passwordToggle.hide();
    message.textContent = '';
    render();
    title.focus();
  });
  back.addEventListener('click', onBack);

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    passwordToggle.hide();
    const givenName = toName(name.value);
    if (creating && givenName === null) {
      message.textContent = NAME_REQUIREMENTS;
      name.focus();
      return;
    }
    if (creating && !isValidSignupPassword(password.value)) {
      message.textContent = PASSWORD_REQUIREMENTS;
      password.focus();
      return;
    }
    const body = {
      email: email.value,
      password: password.value,
      ...(creating && { name: givenName }),
    };
    submit.disabled = switchMode.disabled = back.disabled = true;
    message.textContent = '';
    void accountRequest<AccountSession>(creating ? 'signup' : 'login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
      .then(onSignIn)
      .catch((error: unknown) => {
        message.textContent = errorMessage(error);
      })
      .finally(() => {
        submit.disabled = switchMode.disabled = back.disabled = false;
      });
  });

  render();
  return screen;
}
