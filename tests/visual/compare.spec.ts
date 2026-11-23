import { expect, test, type Page } from '@playwright/test';
import { expectFullPage, expectScreen, openApp } from './app';

async function startComparing(page: Page, name: string): Promise<void> {
  await openApp(page);
  await page.getByRole('button', { name: `Compare ${name} with another value` }).click();
}

test('comparing waits for a second value, saying so above the selection', async ({ page }) => {
  await startComparing(page, 'Honesty');
  await expect(page.getByText('Choose another value to compare with Honesty.')).toBeVisible();
  await expect(page.locator('.selection-bar')).toHaveScreenshot('compare-waiting.png');
});

test('two values side by side, with how they connect', async ({ page }) => {
  await startComparing(page, 'Honesty');
  await page.getByRole('button', { name: 'Compare Kindness with Honesty' }).click();
  await expectScreen(page, 'Honesty and Kindness');
  await page.locator('#compare-1-principle-new').fill('Say hard things gently');
  await page.locator('#compare-1-principle-new').press('Enter');
  await expect(page.getByText('Unsaved changes to Kindness.')).toBeVisible();
  await expectFullPage(page, 'compare.png');
});
