import { expect, test, type Page } from '@playwright/test';
import { COMPASS, COMPASS_WITH_A_YEAR, compassValue, expectFullPage, expectScreen } from './app';
import { openApp } from './app';

/** From today's check-in to Love's evolution, through My values. */
async function openLoveOverTime(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'My values' }).click();
  await compassValue(page, 'Love').click();
  await page.getByRole('button', { name: 'See evolution' }).click();
  await expectScreen(page, 'Love over time');
}

test('the last 7 days: a point for each day checked in, the line broken on days without one', async ({ page }) => {
  await openApp(page, { device: COMPASS });
  await openLoveOverTime(page);
  await expect(page.getByRole('button', { name: 'Last 7 days' })).toHaveAttribute('aria-pressed', 'true');
  await expectFullPage(page, 'last-7-days.png');
});

test('pressing a day shows how the value was lived that day', async ({ page }) => {
  await openApp(page, { device: COMPASS });
  await openLoveOverTime(page);
  await page.getByRole('button', { name: 'Friday 20 November: 4. Show this day.' }).press('Enter');
  await expect(page.getByRole('heading', { name: 'Love on Friday 20 November' })).toBeFocused();
  await expectFullPage(page, 'day.png');
});

test('the last year: each point averages two days', async ({ page }) => {
  await openApp(page, { device: COMPASS_WITH_A_YEAR });
  await openLoveOverTime(page);
  await page.getByRole('button', { name: 'Last year' }).click();
  await expect(page.getByText('Each point is the average of 2 days.')).toBeVisible();
  await expectFullPage(page, 'last-year.png');
});

test('another area of life over the same period', async ({ page }) => {
  await openApp(page, { device: COMPASS_WITH_A_YEAR });
  await openLoveOverTime(page);
  await page.getByRole('button', { name: 'Last year' }).click();
  await page.getByRole('tab', { name: 'Health' }).click();
  await expect(page.getByRole('button', { name: 'Last year' })).toHaveAttribute('aria-pressed', 'true');
  await expectFullPage(page, 'last-year-health.png');
});

test('the next value, in the same area and period', async ({ page }) => {
  await openApp(page, { device: COMPASS_WITH_A_YEAR });
  await openLoveOverTime(page);
  await page.getByRole('button', { name: 'Last year' }).click();
  await page.getByRole('tab', { name: 'Health' }).click();
  await page.getByRole('button', { name: 'Next value: Trust' }).click();
  await expectScreen(page, 'Trust over time');
  await expect(page.getByRole('tab', { name: 'Health' })).toHaveAttribute('aria-selected', 'true');
  await expectFullPage(page, 'next-value.png');
});

test('pressing an averaged point shows just its days, as a custom period', async ({ page }) => {
  await openApp(page, { device: COMPASS_WITH_A_YEAR });
  await openLoveOverTime(page);
  await page.getByRole('button', { name: 'Last year' }).click();
  // Browsers may write the range with thin spaces around the dash.
  await page.getByRole('button', { name: /^22\s*–\s*23 November 2025: average/ }).press('Enter');
  await expect(page.getByRole('button', { name: 'Custom' })).toHaveAttribute('aria-pressed', 'true');
  await expectFullPage(page, 'custom-days.png');
});
