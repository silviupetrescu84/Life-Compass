/** Invites someone building their compass without an account to create one. */
export function createAccountInvitation(onCreateAccount: () => void): HTMLElement {
  const invitation = document.createElement('section');
  invitation.className = 'compass-account';
  invitation.innerHTML = `
    <h2>Keep your compass</h2>
    <p>Your compass is saved on this device only. Create an account to keep it safe and come back to it anywhere.</p>
    <button type="button" class="primary-button">Create account</button>
  `;
  invitation.setAttribute('aria-label', 'Keep your compass');
  invitation.querySelector('button')!.addEventListener('click', onCreateAccount);
  return invitation;
}
