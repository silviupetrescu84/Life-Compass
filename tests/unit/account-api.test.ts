import { expect, test, vi } from 'vitest';
import { createAccountApi } from '../../src/app/account-api';
import { json, noContent } from '../support/main-app';

test('each profile and friends call goes to its route as the account, with what it names', async () => {
  const overview = { friends: [], incoming: [], outgoing: [] };
  const fetch = vi.fn<typeof globalThis.fetch>(() => Promise.resolve(json({ overview })));
  vi.stubGlobal('fetch', fetch);
  const api = createAccountApi(7);
  const headers = { 'Content-Type': 'application/json', 'X-Life-Compass-Account': '7' };
  const calls: [Promise<unknown>, string, RequestInit][] = [
    [api.friends(), '/api/friends', { headers }],
    [
      api.requestFriend('ben@example.test'),
      '/api/friends/requests',
      { method: 'POST', headers, body: '{"email":"ben@example.test"}' },
    ],
    [api.accept(2), '/api/friends/accept', { method: 'POST', headers, body: '{"accountId":2}' }],
    [api.decline(3), '/api/friends/decline', { method: 'POST', headers, body: '{"accountId":3}' }],
    [
      api.cancel('cai@example.test'),
      '/api/friends/cancel',
      { method: 'POST', headers, body: '{"email":"cai@example.test"}' },
    ],
    [api.remove(4), '/api/friends/remove', { method: 'POST', headers, body: '{"accountId":4}' }],
  ];
  for (const [call] of calls) await expect(call).resolves.toEqual({ overview });
  expect(fetch.mock.calls).toEqual(calls.map(([, path, init]) => [path, init]));

  fetch.mockResolvedValueOnce(noContent());
  await expect(api.saveName('Sam')).resolves.toBeUndefined();
  expect(fetch).toHaveBeenLastCalledWith('/api/profile', { method: 'PUT', headers, body: '{"name":"Sam"}' });
});
