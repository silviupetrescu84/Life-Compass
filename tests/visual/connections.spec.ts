import { expect, test, type Page } from '@playwright/test';
import { COMPASS, compassValue, expectFullPage, expectScreen, openApp } from './app';

const explore = (page: Page, name: string) =>
  page.getByRole('button', { name: `Explore how ${name} connects with other values` });

test('each value card has an eye to see everything about it, a compare button, and a magnifying glass for its connections', async ({
  page,
}) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Love & Relationships' }).click();
  await expect(explore(page, 'Love')).toBeVisible();
  // Away from the cards, so none shows as hovered.
  await page.mouse.move(0, 0);
  // Only the cards: on the whole page, the selection bar fixed at the bottom of the window covers some.
  await expect(page.locator('.value-category:not([hidden])')).toHaveScreenshot('value-cards.png');
});

test('from choosing values: a value in the centre with only the values it connects to', async ({ page }) => {
  await openApp(page);
  await explore(page, 'Honesty').click();
  await expectScreen(page, 'Honesty');
  await expect(page.getByRole('button', { name: 'Back to choosing values' })).toBeVisible();
  await expectFullPage(page, 'connections.png');
});

test('a question mark on a line explains the connection in place', async ({ page }) => {
  await openApp(page);
  await explore(page, 'Responsibility').click();
  await page.getByRole('button', { name: 'How Responsibility and Rest can be in tension' }).click();
  await expect(page.getByText('Meeting obligations can crowd out recovery unless limits are respected.')).toBeVisible();
  await expectFullPage(page, 'connection-explained.png');
});

test('from My values: choosing a connected value moves it to the centre', async ({ page }) => {
  await openApp(page, { device: COMPASS });
  await page.getByRole('button', { name: 'My values' }).click();
  await compassValue(page, 'Love').click();
  await explore(page, 'Love').click();
  await page.getByRole('button', { name: 'Compassion, reinforces' }).click();
  await expectScreen(page, 'Compassion');
  await expect(page.getByRole('button', { name: 'Back to My values' })).toBeVisible();
  await expectFullPage(page, 'connections-moved.png');
});
