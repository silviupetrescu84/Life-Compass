import { expect, test } from '@playwright/test';
import { SELECTION_STORAGE_KEY } from '../../src/shared/compass-data';
import { COMPASS, compassValue, expectFullPage, expectScreen, openApp } from './app';

// Parts of the page below the fold are captured with the whole page: element screenshots need scrolling,
// and an element whose height is not a whole number of pixels can then round differently between shots.

const CHECK_IN = 'How did you live your values?';

test('first visit: choosing values, with Sign in and Create account at the top right', async ({ page }) => {
  await openApp(page);
  await expectScreen(page, 'What matters most to you?');
  await expect(page).toHaveScreenshot('explore.png');
});

test('six values chosen: the selection bar is ready to continue', async ({ page }) => {
  await openApp(page, { device: { [SELECTION_STORAGE_KEY]: COMPASS[SELECTION_STORAGE_KEY] } });
  await expect(page.getByText('6 of 6 values selected')).toBeVisible();
  await expect(page.locator('.selection-bar')).toHaveScreenshot('selection-ready.png');
});

test('a search without matches explains how to find values again', async ({ page }) => {
  await openApp(page);
  await page.getByLabel('Search values').fill('no such value');
  await expect(page.getByRole('heading', { name: 'No matching values' })).toBeVisible();
  await expectFullPage(page, 'no-matches.png');
});

test('search finds values by their actions and says why each matched', async ({ page }) => {
  await openApp(page);
  await page.getByLabel('Search values').fill('thoughtful gesture');
  await expect(page.getByText('3 values to explore')).toBeVisible();
  await page.mouse.move(0, 0);
  // Only the results: on the whole page, the selection bar fixed at the bottom of the window covers some.
  await expect(page.locator('.values-results')).toHaveScreenshot('search-results.png');
});

test("today's check-in, at the first area still to do, with the calendar and the invitation", async ({ page }) => {
  await openApp(page, { device: COMPASS });
  await expectScreen(page, CHECK_IN);
  await expect(page.getByRole('tab', { name: 'Health' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText('Health is not checked in today yet.')).toBeVisible();
  await expectFullPage(page, 'check-in.png');
});

test('an earlier day without a check-in, after changing a rating', async ({ page }) => {
  await openApp(page, { device: COMPASS });
  await page.getByRole('button', { name: 'Thursday 19 November' }).click();
  await page.getByRole('slider', { name: 'Trust rating' }).press('ArrowDown');
  await expect(page.getByText('Unsaved changes to General on Thursday 19 November.')).toBeVisible();
  await expectFullPage(page, 'check-in-earlier-day.png');
});

test('My values: the average of every check-in, which cannot be changed there', async ({ page }) => {
  await openApp(page, { device: COMPASS });
  await page.getByRole('button', { name: 'My values' }).click();
  await expectScreen(page, 'My values');
  await expect(page.getByRole('img', { name: 'Love: 4.7 out of 5' })).toBeAttached();
  await expectFullPage(page, 'my-values.png');
});

test('My values in another area of life', async ({ page }) => {
  await openApp(page, { device: COMPASS });
  await page.getByRole('button', { name: 'My values' }).click();
  await page.getByRole('tab', { name: 'Health' }).click();
  await expect(page.getByRole('img', { name: 'Love: 3.5 out of 5' })).toBeAttached();
  await expectFullPage(page, 'my-values-health.png');
});

test("a value's description, today's actions, notes, principles, and reflection questions on My values", async ({
  page,
}) => {
  await openApp(page, { device: COMPASS });
  await page.getByRole('button', { name: 'My values' }).click();
  await compassValue(page, 'Love').click();
  // The screen of any value, opened from choosing values, has the same parts, so these look in My values only.
  const myValues = page.locator('.compass-screen');
  await expect(myValues.getByLabel('What Love means to me')).toHaveValue('Choosing care, even when it is hard.');
  await myValues.locator('.done-toggle').first().click();
  await myValues.getByLabel('Something else you did today').fill('Listened without rushing');
  await myValues.getByLabel('Something else you did today').press('Enter');
  await expect(myValues.getByText('2 of 5 actions today')).toBeVisible();
  await expectFullPage(page, 'value-notes.png');
});

test('the header stays in view at the bottom of a long page, leading to My values and the daily check-in', async ({
  page,
}) => {
  await openApp(page, { device: COMPASS });
  await page.getByRole('button', { name: 'My values' }).click();
  await expect(page.getByRole('button', { name: 'My values', exact: true })).toHaveAttribute('aria-current', 'page');
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.mouse.move(0, 400);
  await expect(page).toHaveScreenshot('header-in-view.png');
});

test('starting again asks for confirmation first', async ({ page }) => {
  await openApp(page, { device: COMPASS });
  await page.getByRole('button', { name: 'My values' }).click();
  await page.getByRole('button', { name: 'Start again' }).click();
  await expectFullPage(page, 'start-again.png');
});

test('a values conflict between the last two values chosen, with answers typed in', async ({ page }) => {
  await openApp(page, { device: COMPASS });
  await page.getByRole('button', { name: 'My values' }).click();
  await page.getByRole('button', { name: 'Values conflict' }).click();
  await page.getByRole('button', { name: 'Courage: choose to compare' }).click();
  await page.getByRole('button', { name: 'Love: choose to compare' }).click();
  await page.getByRole('button', { name: 'Trust: choose to compare' }).click();
  await page
    .getByLabel('When/where do these values feel difficult to balance?')
    .fill('When a friend asks me to keep a secret.');
  await page.getByLabel('How can you honor both?').fill('Be open about what I can and cannot promise.');
  await expect(page.getByText('Unsaved changes to Love and Trust.')).toBeVisible();
  await expectFullPage(page, 'values-conflict.png');
});
