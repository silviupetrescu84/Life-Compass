import { expect, test } from '@playwright/test';
import type { AreaAverages } from '../../src/features/check-ins/check-ins';
import type { FriendsOverview } from '../../src/shared/friends';
import { expectFullPage, expectScreen, openApp, signedInSession } from './app';

const BEN_AVERAGES: AreaAverages = {
  general: { trust: 4.2, courage: 3, joy: 4.8, love: 3.5, curiosity: 4, balance: 2.5 },
  relationships: { trust: 4.6, love: 4.1, joy: 4 },
  health: { trust: 3.1, courage: 2.2, joy: 3.9, love: 3, curiosity: 3.3, balance: 1.8 },
  work: {},
  leisure: { joy: 5, curiosity: 4.5 },
};
const OVERVIEW: FriendsOverview = {
  incoming: [{ accountId: 2, name: 'Ana Lima', email: 'ana@example.test' }],
  friends: [
    {
      accountId: 3,
      name: 'Ben Okafor',
      email: 'ben@example.test',
      valueIds: ['trust', 'courage', 'joy', 'love', 'curiosity', 'balance'],
      averages: BEN_AVERAGES,
      notes: {
        love: {
          definition: 'Showing up for the people I care about, especially when it is inconvenient.',
          reflection: '',
          principles: ['Call my parents every Sunday', 'Ask before advising'],
          answers: { 'love-reflection-03': 'I slow down and say what I appreciate first.' },
        },
      },
    },
    {
      accountId: 4,
      name: '',
      email: 'quiet@example.test',
      valueIds: [],
      averages: { general: {}, relationships: {}, health: {}, work: {}, leisure: {} },
      notes: {},
    },
  ],
  outgoing: ['cai@example.test'],
};
const withFriends = {
  session: { status: 200, json: signedInSession() },
  friends: { status: 200, json: { overview: OVERVIEW } },
} as const;

test('friends: requests to answer, friends to compare with, and requests waiting', async ({ page }) => {
  await openApp(page, { api: withFriends });
  await page.getByRole('button', { name: 'Friends' }).click();
  await expectScreen(page, 'Friends');
  await expect(page.getByText('Ana Lima')).toBeVisible();
  await expectFullPage(page, 'friends.png');
});

test("comparing with a friend: both compasses in one area, and a shared value's averages and notes side by side", async ({
  page,
}) => {
  await openApp(page, { api: withFriends });
  await page.getByRole('button', { name: 'Friends' }).click();
  await page.getByRole('button', { name: 'Compare values with Ben Okafor' }).click();
  await expectScreen(page, 'You and Ben Okafor');
  await page.getByRole('tab', { name: 'Health' }).click();
  await page.getByRole('button', { name: 'Love: compare how you each live it' }).first().click();
  await expect(page.getByRole('heading', { name: 'What Love means' })).toBeVisible();
  await page.mouse.move(0, 0);
  await expectFullPage(page, 'friend-compare.png');
});

test('the Friends button shows how many requests are waiting', async ({ page }) => {
  await openApp(page, { api: { session: { status: 200, json: { ...signedInSession(), friendRequests: 2 } } } });
  await expect(page.getByRole('button', { name: 'Friends, 2 requests waiting' })).toBeVisible();
  await expect(page.locator('.site-header')).toHaveScreenshot('friend-requests-badge.png');
});

test('the profile, with the name friends see', async ({ page }) => {
  await openApp(page, { api: { session: { status: 200, json: signedInSession() }, profile: { status: 204 } } });
  await page.getByRole('button', { name: 'Your profile: Sam Rivers' }).click();
  await expectScreen(page, 'Your profile');
  await page.getByLabel('Your name').fill('Sam R.');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Your name is saved.')).toBeVisible();
  await expectFullPage(page, 'profile.png');
});
