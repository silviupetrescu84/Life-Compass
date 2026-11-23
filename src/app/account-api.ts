import type { FriendsChange } from '../shared/friends';
import { accountHeaders, accountRequest } from './accounts';

// The account's profile and friends, kept on the server and asked for when shown.
export function createAccountApi(accountId: number) {
  const headers = accountHeaders(accountId);
  const send = <T>(method: 'POST' | 'PUT', path: string, body: unknown) =>
    accountRequest<T>(path, { method, headers, body: JSON.stringify(body) });
  return {
    saveName: (name: string) => send<void>('PUT', 'profile', { name }),
    friends: () => accountRequest<FriendsChange>('friends', { headers }),
    requestFriend: (email: string) => send<FriendsChange>('POST', 'friends/requests', { email }),
    accept: (requesterId: number) => send<FriendsChange>('POST', 'friends/accept', { accountId: requesterId }),
    decline: (requesterId: number) => send<FriendsChange>('POST', 'friends/decline', { accountId: requesterId }),
    cancel: (email: string) => send<FriendsChange>('POST', 'friends/cancel', { email }),
    remove: (friendId: number) => send<FriendsChange>('POST', 'friends/remove', { accountId: friendId }),
  };
}

export type AccountApi = ReturnType<typeof createAccountApi>;
