import { expect, type Page } from '@playwright/test';
import {
  CHECK_INS_STORAGE_KEY,
  CORE_STORAGE_KEY,
  DONE_ACTIONS_STORAGE_KEY,
  NOTES_STORAGE_KEY,
  SELECTION_STORAGE_KEY,
  type AccountSession,
  type CompassData,
} from '../../src/shared/compass-data';
import { SIX_VALUE_IDS } from '../support/fixtures';

// Helpers for the visual tests, which drive the real app in Chromium with a stubbed account API.

type ApiRoute = 'session' | 'signup' | 'login' | 'logout' | 'compass' | 'profile' | 'friends' | 'friends/requests';
type ApiAnswer = { readonly status: number; readonly json?: unknown } | 'offline';

export const EMAIL = 'person@example.test';
export const NAME = 'Sam Rivers';

/** The screenshots are taken on this day, at noon in the browser's time zone (UTC in the config). */
const NOW = new Date('2026-11-21T12:00:00Z');

/** Ratings for the six values in SIX_VALUE_IDS order: love, trust, kindness, patience, honesty, courage. */
const day = (...ratings: number[]) => Object.fromEntries(SIX_VALUE_IDS.map((id, index) => [id, ratings[index]]));

/**
 * A compass with six values, check-ins on three days with varied ratings, and on Love notes, an answer to a
 * reflection question, and actions done, so every part of each screen has content. 18 November has every
 * area checked in; 20 November and today only some, so today's check-in opens at Health. In General, Love averages 4.7 and Courage 1.3.
 */
export const COMPASS: CompassData = {
  [SELECTION_STORAGE_KEY]: JSON.stringify(SIX_VALUE_IDS),
  [CORE_STORAGE_KEY]: JSON.stringify(SIX_VALUE_IDS),
  [NOTES_STORAGE_KEY]: JSON.stringify({
    love: {
      definition: 'Choosing care, even when it is hard.',
      reflection: 'I want to listen more at home.',
      principles: ['Listen before giving advice', 'Show up when it is hard'],
      answers: { 'love-reflection-01': 'When my brother helped me move, without being asked.' },
    },
  }),
  [CHECK_INS_STORAGE_KEY]: JSON.stringify({
    '2026-11-18': {
      general: day(5, 3, 2, 4, 5, 1),
      relationships: day(4, 4, 3, 3, 4, 2),
      health: day(3, 2, 2, 3, 3, 2),
      work: day(2, 3, 4, 2, 3, 3),
      leisure: day(5, 4, 3, 4, 5, 2),
    },
    '2026-11-20': { general: day(4, 4, 3, 3, 4, 2), health: day(4, 3, 3, 4, 4, 3) },
    '2026-11-21': { general: day(5, 4, 2, 3, 5, 1), relationships: day(5, 5, 4, 4, 5, 3) },
  }),
  [DONE_ACTIONS_STORAGE_KEY]: JSON.stringify({
    '2026-11-20': { love: ['Called my sister', 'Cooked dinner together'] },
  }),
};

/**
 * COMPASS with a year of check-ins in General and Health: every value follows a slow wave, Health a
 * quicker one, and every fifth day is skipped, so the chart shows both averaged runs of days and gaps.
 */
export const COMPASS_WITH_A_YEAR: CompassData = {
  ...COMPASS,
  [CHECK_INS_STORAGE_KEY]: JSON.stringify(
    Object.fromEntries(
      Array.from({ length: 365 }, (_, index) => {
        const date = new Date(2025, 10, 22 + index);
        const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
        const wave = (speed: number) => Math.min(5, Math.max(1, Math.round(3 + 2 * Math.sin(index / speed))));
        const general = wave(24);
        const health = wave(9);
        return [
          key,
          index % 5 === 4
            ? null
            : { general: day(general, 6 - general, 3, 3, 4, 2), health: day(health, 6 - health, 2, 4, 3, 3) },
        ];
      }).filter(([, ratings]) => ratings !== null),
    ),
  ),
};

export const signedInSession = (data: CompassData = COMPASS): AccountSession => ({
  accountId: 1,
  email: EMAIL,
  name: NAME,
  friendRequests: 0,
  data,
});

/**
 * Answers the app's API requests: not signed in, and saves succeed, unless `answers` say otherwise.
 * Requests without an answer fail loudly, so a screenshot never captures an unexpected state quietly.
 */
async function mockApi(page: Page, answers: Partial<Record<ApiRoute, ApiAnswer>>): Promise<void> {
  const all: Partial<Record<string, ApiAnswer>> = {
    session: { status: 200, json: null },
    compass: { status: 204 },
    logout: { status: 204 },
    ...answers,
  };
  await page.route('**/api/**', async (route) => {
    const name = new URL(route.request().url()).pathname.replace(/^\/api\//, '');
    const answer = all[name] ?? { status: 500, json: { error: `The visual test has no answer for /api/${name}.` } };
    if (answer === 'offline') await route.abort('internetdisconnected');
    else await route.fulfill(answer.json === undefined ? { status: answer.status } : answer);
  });
}

/** Opens the app with `device` already saved in this browser and the API answering as given. */
export async function openApp(
  page: Page,
  { device = {}, api = {} }: { device?: CompassData; api?: Partial<Record<ApiRoute, ApiAnswer>> } = {},
): Promise<void> {
  await mockApi(page, api);
  await page.clock.setFixedTime(NOW);
  // The quiz shuffles its questions; screenshots need the same order, and the same choices, every run.
  await page.addInitScript(() => {
    let state = 2026;
    Math.random = () => {
      state = (state * 16_807) % 2_147_483_647;
      return (state - 1) / 2_147_483_646;
    };
  });
  await page.addInitScript((entries: CompassData) => {
    for (const [key, value] of Object.entries(entries)) window.localStorage.setItem(key, value);
  }, device);
  await page.goto('/');
}

/** The heading of the screen on display. */
export const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });

export async function expectScreen(page: Page, name: string): Promise<void> {
  await expect(heading(page, name)).toBeVisible();
}

/** A value's name on My values, which opens its description and notes. */
export const compassValue = (page: Page, name: string) =>
  page.getByRole('button', { name: `${name}: show value description and your notes` });

/**
 * Expects the whole page to match a screenshot, taken from the top: the header stays in view as the page
 * scrolls, so a page left scrolled, such as after a click, would show it partway down.
 */
export async function expectFullPage(page: Page, name: string): Promise<void> {
  await page.evaluate(() => window.scrollTo(0, 0));
  // Long pages, such as a value's notes on a phone, take a while to capture twice, as stability needs.
  await expect(page).toHaveScreenshot(name, { fullPage: true, timeout: 15_000 });
}
