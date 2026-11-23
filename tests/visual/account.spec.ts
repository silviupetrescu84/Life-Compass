import { expect, test, type Page } from '@playwright/test';
import { COMPASS, EMAIL, expectFullPage, expectScreen, NAME, openApp, signedInSession } from './app';

const headerButton = (page: Page, name: string) => page.locator('.account-controls').getByRole('button', { name });

/** Fills in the account form and submits it with Enter; clicking would scroll the page to the button first. */
async function submitAccountForm(page: Page): Promise<void> {
  const name = page.getByLabel('Your name');
  if (await name.isVisible()) await name.fill(NAME);
  await page.getByLabel('Email address').fill(EMAIL);
  await page.getByLabel('Password', { exact: true }).fill('Long password!');
  await page.getByLabel('Password', { exact: true }).press('Enter');
}

test('create account, opened from the top right', async ({ page }) => {
  await openApp(page);
  await headerButton(page, 'Create account').click();
  await expectScreen(page, 'Create account');
  await expect(page).toHaveScreenshot('create-account.png');
});

test('the eye button shows the password while typing it', async ({ page }) => {
  await openApp(page);
  await headerButton(page, 'Create account').click();
  await page.getByLabel('Password', { exact: true }).fill('Testpass01!');
  await page.getByRole('button', { name: 'Show password' }).click();
  await expect(page.getByRole('button', { name: 'Hide password' })).toBeVisible();
  await expect(page).toHaveScreenshot('password-shown.png');
});

test('sign in, showing an error from the server', async ({ page }) => {
  await openApp(page, { api: { login: { status: 401, json: { error: 'Email or password is incorrect.' } } } });
  await headerButton(page, 'Sign in').click();
  await submitAccountForm(page);
  await expect(page.getByRole('alert')).toHaveText('Email or password is incorrect.');
  await expect(page).toHaveScreenshot('sign-in-error.png');
});

test('after creating an account from the check-in, the compass is saved to it', async ({ page }) => {
  await openApp(page, { device: COMPASS, api: { signup: { status: 201, json: signedInSession({}) } } });
  await page.locator('.check-in-screen .compass-account').getByRole('button', { name: 'Create account' }).click();
  await submitAccountForm(page);
  await expect(page.getByText('Your compass is now saved to your account.')).toBeVisible();
  await expect(page).toHaveScreenshot('compass-moved-to-account.png');
});

test("signed in: today's check-in from the account, with their name, Friends, and Log out at the top right", async ({
  page,
}) => {
  await openApp(page, { api: { session: { status: 200, json: signedInSession() } } });
  await expectScreen(page, 'How did you live your values?');
  await expectFullPage(page, 'signed-in-check-in.png');
});

test('when the session cannot be checked, the visitor can try again', async ({ page }) => {
  await openApp(page, { api: { session: 'offline' } });
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  await expect(page).toHaveScreenshot('offline.png');
});
