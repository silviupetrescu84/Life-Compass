import { expect, test, type Page } from '@playwright/test';
import { expectFullPage, expectScreen, openApp } from './app';

async function startQuiz(page: Page): Promise<void> {
  await openApp(page);
  await page.getByRole('button', { name: 'Take the values quiz' }).click();
  await expectScreen(page, 'Discover what matters to you');
}

/** Opens the first question listed and answers it with its first answer. */
async function answerFirstQuestion(page: Page): Promise<void> {
  await page.locator('.quiz-question').first().click();
  await page.locator('.quiz-answers:not([hidden]) .quiz-answer').first().click();
}

test('the quiz starts with the exploratory questions, one of them open', async ({ page }) => {
  await startQuiz(page);
  await page.locator('.quiz-question').first().click();
  await expect(page.locator('.quiz-question').first()).toHaveAttribute('aria-expanded', 'true');
  await expectFullPage(page, 'choose-first-question.png');
});

test('then one question at a time', async ({ page }) => {
  await startQuiz(page);
  await answerFirstQuestion(page);
  await expect(page.getByText('Question 2 of 5')).toBeVisible();
  // Away from the answers, so none shows as hovered.
  await page.mouse.move(0, 0);
  await expectFullPage(page, 'next-question.png');
});

test('a finished quiz returns to choosing values, with the six it suggests chosen', async ({ page }) => {
  await startQuiz(page);
  await answerFirstQuestion(page);
  for (let step = 2; step <= 5; step++) await page.locator('.quiz-answer').first().click();
  await expectScreen(page, 'What matters most to you?');
  await expect(page.getByText('6 of 6 values selected')).toBeVisible();
  await expect(page).toHaveScreenshot('quiz-values-chosen.png');
});
