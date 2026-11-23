import { afterEach, beforeEach, vi } from 'vitest';

/** The day the tests run on, whatever the real date is. */
export const TODAY = '2026-11-21';

/** Makes every test in the file run on TODAY, at noon local time; only Date is faked, timers run as usual. */
export function useFixedToday(): void {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 21, 12));
  });
  afterEach(() => {
    vi.useRealTimers();
  });
}
