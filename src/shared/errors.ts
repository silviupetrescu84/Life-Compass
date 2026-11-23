/** Shown when a request fails without a more specific explanation. */
export const REQUEST_FAILED_MESSAGE = 'Life Compass could not complete the request. Try again.';

/** The message to show for a caught value, which TypeScript rightly types as `unknown`. */
export function errorMessage(error: unknown): string {
  return error instanceof Error && error.message ? error.message : REQUEST_FAILED_MESSAGE;
}
