import { expect, vi } from 'vitest';
import { $, findByText, type } from './dom';

// Helpers for tests that start the whole app (src/app/main.ts) against a stubbed fetch.

export const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
export const noContent = () => new Response(null, { status: 204 });
export const badSave = () => json({ error: 'Save failed. Try again.' }, 500);

/** Starts the app afresh on an empty page. */
export function startApp() {
  document.body.innerHTML = '<div id="app"></div>';
  vi.resetModules();
  return import('../../src/app/main');
}

/** The heading of whatever is on screen. */
export const heading = () =>
  [...document.querySelectorAll('main h1')].find((item) => !item.closest('[hidden]'))?.textContent;
export const button = (selector: string) => $<HTMLButtonElement>(document, selector);
/** A button at the top right of the header, such as "Sign in" or "Log out". */
export const headerButton = (label: string) =>
  findByText<HTMLButtonElement>(document, '.account-controls button', label);
/** A button in the header's navigation, such as "My values". */
export const navButton = (label: string) => findByText<HTMLButtonElement>(document, '.site-nav button', label);
export const headerLabels = () =>
  [...document.querySelectorAll('.account-controls:not([hidden]) > *')].map((item) => item.textContent);

/** The header's skip link leads to the one main landmark of whichever screen is showing. */
export function expectSkipLinkToMain(): void {
  const mains = [...document.querySelectorAll('main')];
  expect(mains).toHaveLength(1);
  const target = $(document, '.skip-link').getAttribute('href');
  expect(document.querySelector(target ?? '')).toBe(mains[0]);
}

/** Fills in and submits the account form; the name is only sent when creating an account. */
export function submitAccountForm(email: string, password: string, name = 'Sam Rivers'): void {
  type($<HTMLInputElement>(document, '#account-name'), name);
  type($<HTMLInputElement>(document, '#account-email'), email);
  type($<HTMLInputElement>(document, '#account-password'), password);
  $(document, '.account-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
}

/** The JSON body of the nth fetch call. */
export function requestBody(fetch: { mock: { calls: Parameters<typeof globalThis.fetch>[] } }, index: number): unknown {
  return JSON.parse(fetch.mock.calls[index]?.[1]?.body as string);
}
