import { createMainContent } from '../shared/components/MainContent';
import { errorMessage } from '../shared/errors';
import { NAME_MAX_LENGTH, NAME_REQUIREMENTS, toName } from '../shared/profile';

export interface ProfileScreenOptions {
  readonly email: string;
  /** Empty for accounts made before names were asked for. */
  readonly name: string;
  /** Saves the name to the account, rejecting with what went wrong. */
  readonly saveName: (name: string) => Promise<void>;
  /** Called once a new name is saved. */
  readonly onSaved: (name: string) => void;
  readonly onBack: () => void;
}

// The account's own details: the name friends see, which can be changed, and the email it signs in with.
export function createProfileScreen({ email, name, saveName, onSaved, onBack }: ProfileScreenOptions): HTMLElement {
  const screen = createMainContent('account-screen');
  screen.innerHTML = `
    <section class="account-card" aria-labelledby="profile-title">
      <button type="button" class="text-button account-back">Back to my values</button>
      <h1 id="profile-title" tabindex="-1">Your profile</h1>
      <p class="account-introduction">Your name is what friends see when you ask to be friends, and beside your values.</p>
      <form class="account-form profile-form">
        <label for="profile-name">Your name</label>
        <input id="profile-name" type="text" autocomplete="name" maxlength="${NAME_MAX_LENGTH}" required />
        <p class="profile-email">Email: <span></span></p>
        <p class="account-error" role="alert"></p>
        <p class="profile-status" role="status"></p>
        <button type="submit" class="primary-button">Save</button>
      </form>
    </section>
  `;
  const form = screen.querySelector('form')!;
  const input = screen.querySelector<HTMLInputElement>('#profile-name')!;
  const error = screen.querySelector<HTMLElement>('.account-error')!;
  const status = screen.querySelector<HTMLElement>('.profile-status')!;
  const submit = form.querySelector('button')!;
  input.value = name;
  screen.querySelector('.profile-email span')!.textContent = email;
  screen.querySelector('.account-back')!.addEventListener('click', onBack);
  if (!name) status.textContent = 'Add your name, so friends know who you are.';

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    const next = toName(input.value);
    status.textContent = error.textContent = '';
    if (next === null) {
      error.textContent = NAME_REQUIREMENTS;
      input.focus();
      return;
    }
    submit.disabled = true;
    void saveName(next)
      .then(() => {
        input.value = next;
        status.textContent = 'Your name is saved.';
        onSaved(next);
      })
      .catch((reason: unknown) => {
        error.textContent = errorMessage(reason);
      })
      .finally(() => {
        submit.disabled = false;
      });
  });
  return screen;
}
