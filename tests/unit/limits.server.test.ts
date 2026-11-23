import { afterEach, expect, test, vi } from 'vitest';
import { clientAddress } from '../../server/client-address';
import { createRateLimiter } from '../../server/rate-limit';

afterEach(() => {
  vi.useRealTimers();
});

test('without trusted proxies, the socket address is the client and forwarded addresses are ignored', () => {
  expect(clientAddress('192.0.2.1', '203.0.113.9', 0)).toBe('192.0.2.1');
  expect(clientAddress(undefined, undefined, 0), 'a closed socket has no address').toBe('unknown');
});

test('behind trusted proxies, the client is the address the outermost trusted proxy saw', () => {
  const proxy = '10.0.0.2';
  expect(clientAddress(proxy, '203.0.113.9', 1)).toBe('203.0.113.9');
  expect(clientAddress(proxy, '198.51.100.7, 203.0.113.9', 1), 'entries before it may be forged').toBe('203.0.113.9');
  expect(clientAddress(proxy, ['198.51.100.7', ' 203.0.113.9 ,'], 1), 'repeated headers in order').toBe('203.0.113.9');
  expect(clientAddress(proxy, '198.51.100.7, 203.0.113.9, 10.0.0.1', 2), 'two proxies').toBe('203.0.113.9');
  expect(clientAddress(proxy, '203.0.113.9', 2), 'fewer entries than proxies').toBe('203.0.113.9');
  expect(clientAddress(proxy, '2001:db8::1', 1), 'IPv6').toBe('2001:db8::1');
  for (const header of [undefined, '', ' , ', []]) {
    expect(clientAddress(proxy, header, 1), `no forwarded address: ${JSON.stringify(header)}`).toBe(proxy);
  }
  expect(clientAddress(undefined, undefined, 1)).toBe('unknown');
});

test('rate limits allow a number of attempts per key, then block until the window ends', () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  const limiter = createRateLimiter({ maxAttempts: 3, windowMs: 1000 });
  const attempts = (key: string, count: number) => Array.from({ length: count }, () => limiter.tryAttempt(key));
  expect(attempts('a', 4)).toStrictEqual([true, true, true, false]);
  expect(limiter.tryAttempt('b'), 'keys are counted separately').toBe(true);

  vi.advanceTimersByTime(999);
  expect(limiter.tryAttempt('a'), 'blocked attempts do not extend the window').toBe(false);
  vi.advanceTimersByTime(1);
  expect(attempts('a', 4), 'a new window').toStrictEqual([true, true, true, false]);

  limiter.reset('a');
  expect(limiter.tryAttempt('a'), 'reset forgets earlier attempts').toBe(true);
});

test('expired keys are dropped, so the limiter does not grow without bound', () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  const limiter = createRateLimiter({ maxAttempts: 1, windowMs: 1000 });
  for (let key = 0; key < 100; key++) limiter.tryAttempt(`old-${key}`);
  vi.advanceTimersByTime(500);
  limiter.tryAttempt('newer');
  expect(limiter.size()).toBe(101);
  vi.advanceTimersByTime(500);
  limiter.tryAttempt('newest');
  expect(limiter.size(), 'only keys whose window is still open remain').toBe(2);
  limiter.reset('newer');
  limiter.tryAttempt('newer');
  vi.advanceTimersByTime(500);
  limiter.tryAttempt('latest');
  expect(limiter.size(), 'a key tried again after a reset gets a new window').toBe(3);
});
