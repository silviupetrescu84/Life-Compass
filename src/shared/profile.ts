// Profile rules shared by the forms and the server, so both always agree.

export const NAME_MAX_LENGTH = 80;
export const NAME_REQUIREMENTS = `Enter your name, up to ${NAME_MAX_LENGTH} characters.`;

/** A name as typed, trimmed and with runs of spaces made one; null if it is not text, empty, or too long. */
export function toName(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const name = input.trim().replace(/\s+/g, ' ');
  return name !== '' && name.length <= NAME_MAX_LENGTH ? name : null;
}
