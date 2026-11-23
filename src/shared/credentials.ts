// Credential rules shared by the sign-in form and the server, so both always agree.

/** The longest address SMTP allows; the form and the server both enforce it. */
export const EMAIL_MAX_LENGTH = 254;
export const PASSWORD_MIN_LENGTH = 8;
const EMAIL_PATTERN = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z0-9-]+$/;

/** An email address trimmed and in lower case, as accounts are kept; null if it is not a valid address. */
export function toEmail(input: unknown): string | null {
  const email = typeof input === 'string' ? input.trim().toLowerCase() : '';
  return email.length <= EMAIL_MAX_LENGTH && EMAIL_PATTERN.test(email) ? email : null;
}
export const PASSWORD_MAX_LENGTH = 128;

export const PASSWORD_REQUIREMENTS = `Use ${PASSWORD_MIN_LENGTH}–${PASSWORD_MAX_LENGTH} characters, including at least one uppercase letter and one special character.`;

export function isValidSignupPassword(password: string): boolean {
  return (
    password.length <= PASSWORD_MAX_LENGTH &&
    [...password].length >= PASSWORD_MIN_LENGTH &&
    /\p{Lu}/u.test(password) &&
    /[\p{P}\p{S}]/u.test(password)
  );
}

/** Sign-in only checks the length, so passwords saved before the signup rules still work. */
export function isValidLoginPassword(password: string): boolean {
  return password.length >= PASSWORD_MIN_LENGTH && password.length <= PASSWORD_MAX_LENGTH;
}
