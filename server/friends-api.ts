import { toEmail } from '../src/shared/credentials.ts';
import type { FriendsChange } from '../src/shared/friends.ts';
import { MAX_PENDING_REQUESTS, type FriendRequestRefusal, type FriendStore } from './friends-db.ts';
import { RequestError } from './request.ts';

export const FRIEND_ROUTES = [
  'GET /api/friends',
  'POST /api/friends/requests',
  'POST /api/friends/accept',
  'POST /api/friends/decline',
  'POST /api/friends/cancel',
  'POST /api/friends/remove',
] as const;
export type FriendRoute = (typeof FRIEND_ROUTES)[number];

export const isFriendRoute = (route: string): route is FriendRoute =>
  FRIEND_ROUTES.some((friendRoute) => friendRoute === route);

const REFUSALS: Record<FriendRequestRefusal, readonly [status: number, message: string]> = {
  'own-email': [400, 'That is your own email. Enter a friend’s email instead.'],
  'already-friends': [409, 'You are already friends.'],
  'too-many-requests': [
    429,
    `You have ${MAX_PENDING_REQUESTS} requests waiting for an answer. Cancel some before sending more.`,
  ],
};

/** The email a request names, which must be a valid address. */
function emailIn(body: Record<string, unknown>): string {
  const email = toEmail(body.email);
  if (email === null) throw new RequestError(400, 'Enter a valid email address.');
  return email;
}

/** The account a request names, such as whose request to accept. */
function accountIdIn(body: Record<string, unknown>): number {
  const { accountId } = body;
  if (typeof accountId !== 'number' || !Number.isSafeInteger(accountId))
    throw new RequestError(400, 'Invalid request.');
  return accountId;
}

/**
 * Answers a friends route for the signed-in account with friends as they are after it, and for a request,
 * what it did. Asking to be friends answers the same whether or not an account has the email.
 */
export function handleFriends(
  route: FriendRoute,
  friends: FriendStore,
  accountId: number,
  body: Record<string, unknown>,
): FriendsChange {
  switch (route) {
    case 'GET /api/friends':
      break;
    case 'POST /api/friends/requests': {
      const outcome = friends.request(accountId, emailIn(body));
      if (outcome !== 'requested' && outcome !== 'friends') throw new RequestError(...REFUSALS[outcome]);
      return { outcome, overview: friends.overview(accountId) };
    }
    case 'POST /api/friends/accept':
      if (!friends.accept(accountId, accountIdIn(body))) {
        throw new RequestError(404, 'This request is no longer waiting for an answer.');
      }
      break;
    case 'POST /api/friends/decline':
      friends.decline(accountId, accountIdIn(body));
      break;
    case 'POST /api/friends/cancel':
      friends.cancel(accountId, emailIn(body));
      break;
    case 'POST /api/friends/remove':
      friends.remove(accountId, accountIdIn(body));
      break;
  }
  return { overview: friends.overview(accountId) };
}
