export interface RateLimit {
  readonly maxAttempts: number;
  readonly windowMs: number;
}

/** Counts attempts per key, in a window that starts with each key's first attempt. */
export function createRateLimiter({ maxAttempts, windowMs }: RateLimit) {
  // Every window is equally long, so insertion order is also expiry order.
  const attempts = new Map<string, { count: number; expires: number }>();

  return {
    /** Counts an attempt for `key`; false, without counting it, once the key has used up its attempts. */
    tryAttempt(key: string): boolean {
      const now = Date.now();
      for (const [stored, attempt] of attempts) {
        if (attempt.expires > now) break;
        attempts.delete(stored);
      }
      const attempt = attempts.get(key) ?? { count: 0, expires: now + windowMs };
      if (attempt.count >= maxAttempts) return false;
      attempt.count++;
      attempts.set(key, attempt);
      return true;
    },
    /** Forgets a key's attempts, such as after a successful sign-in. */
    reset(key: string): void {
      attempts.delete(key);
    },
    /** How many keys are being tracked; expired keys are dropped on the next attempt. */
    size: (): number => attempts.size,
  };
}
