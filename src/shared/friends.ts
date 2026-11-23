// What the friends API sends, shared by the server and the app.
import type { AreaAverages } from '../features/check-ins/check-ins';
import type { ValueNote } from '../features/values/values.notes';

/** Someone, as their friends and friend requests show them. */
export interface Person {
  readonly accountId: number;
  /** Empty for accounts made before names were asked for. */
  readonly name: string;
  readonly email: string;
}

/**
 * A friend, with the IDs of the values on their compass, empty until they choose them, how they live each
 * (its average rating in each area of life), and what they wrote about the values both friends hold, by
 * value ID. Their other notes, what they did each day, and the days they checked in stay private.
 */
export interface Friend extends Person {
  readonly valueIds: readonly string[];
  readonly averages: AreaAverages;
  readonly notes: Readonly<Partial<Record<string, ValueNote>>>;
}

export interface FriendsOverview {
  readonly friends: readonly Friend[];
  /** People asking to be friends. */
  readonly incoming: readonly Person[];
  /** Emails asked to be friends, waiting for an answer. */
  readonly outgoing: readonly string[];
}

/** What asking to be friends did: a request was sent, or the other person had asked too, so you are friends. */
export type FriendRequestOutcome = 'requested' | 'friends';

/** The answer to every change to friends: what happened, and friends as they are now. */
export interface FriendsChange {
  readonly outcome?: FriendRequestOutcome;
  readonly overview: FriendsOverview;
}

/** How someone is named to others: by name, or by email if they have not given one. */
export const displayName = ({ name, email }: Pick<Person, 'name' | 'email'>): string => name || email;
