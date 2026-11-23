import { defineConfig, devices } from '@playwright/test';

const PORT = 5199;

// Visual tests: screenshots of each screen compared with approved baselines in tests/visual/__screenshots__,
// which stay on each machine and are ignored by git.
// Text renders slightly differently on each operating system, so baselines are kept per platform.
export default defineConfig({
  testDir: 'tests/visual',
  snapshotPathTemplate: '{testDir}/__screenshots__/{platform}/{projectName}/{testFileName}/{arg}{ext}',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  expect: {
    toHaveScreenshot: { animations: 'disabled', caret: 'hide', scale: 'css' },
  },
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    colorScheme: 'light',
    // Scrolling, such as to a day chosen on the calendar, then happens at once, so screenshots never catch it midway.
    reducedMotion: 'reduce',
    locale: 'en-GB',
    timezoneId: 'UTC',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    // Test mode leaves out the account API; each test answers API requests itself (tests/visual/app.ts).
    command: `npx vite --mode test --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: false,
  },
});
