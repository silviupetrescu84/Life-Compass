import { expect, test } from '@playwright/test';
import { expectFullPage, expectScreen, openApp } from './app';

test('the eye on a value card opens everything about the value, to note and act on before choosing it', async ({
  page,
}) => {
  await openApp(page);
  await page.getByRole('button', { name: 'See everything about Kindness' }).click();
  await expectScreen(page, 'Kindness');
  const screen = page.locator('.value-screen');
  await screen.locator('.done-toggle').first().click();
  await screen.getByLabel('New principle').fill('Start with the person in front of me');
  await screen.getByLabel('New principle').press('Enter');
  await screen
    .getByLabel('When is it hardest for you to respond kindly?')
    .fill('When I am tired and someone asks for help.');
  await expect(page.getByText('Unsaved changes to Kindness.')).toBeVisible();
  await expectFullPage(page, 'value.png');
});
