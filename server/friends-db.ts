import type { DatabaseSync, SQLOutputValue } from 'node:sqlite';
import { areaAverages, toDayCheckIn } from '../src/features/check-ins/check-ins.ts';
import { toNote } from '../src/features/values/values.notes.ts';
import { CHECK_INS_STORAGE_KEY, CORE_STORAGE_KEY, NOTES_STORAGE_KEY } from '../src/shared/compass-data.ts';
import type { Friend, FriendRequestOutcome, FriendsOverview, Person } from '../src/shared/friends.ts';

/** How many requests someone may have waiting for an answer at once, so requests cannot be sent in bulk. */
export const MAX_PENDING_REQUESTS = 50;

/** A row with an account's ID, name, and email, as the person it is. */
const toPerson = (row: Record<string, SQLOutputValue>): Person => ({
  accountId: Number(row.accountId),
  name: String(row.name),
  email: String(row.email),
});

/** Why asking to be friends with an email did not send a request. */
export type FriendRequestRefusal = 'own-email' | 'already-friends' | 'too-many-requests';

// Friendships and the requests that lead to them. A request is kept by email, whether or not an account has
// that email yet, so whoever signs in with it sees the request, and asking reveals nothing about accounts.
// A friendship is kept once for each of the two friends.
export function createFriendStore(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS friend_requests (
      requester_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      email TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (requester_id, email)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS friend_requests_email ON friend_requests(email);
    CREATE TABLE IF NOT EXISTS friendships (
      account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      friend_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (account_id, friend_id)
    ) STRICT;
  `);
  const emailOf = db.prepare('SELECT email FROM accounts WHERE id = ?');
  const accountIdOf = db.prepare('SELECT id FROM accounts WHERE email = ?');
  const isFriend = db.prepare('SELECT 1 FROM friendships WHERE account_id = ? AND friend_id = ?');
  const hasRequest = db.prepare('SELECT 1 FROM friend_requests WHERE requester_id = ? AND email = ?');
  const pendingCount = db.prepare('SELECT count(*) AS count FROM friend_requests WHERE requester_id = ?');
  const insertRequest = db.prepare(
    'INSERT INTO friend_requests VALUES (?, ?, ?) ON CONFLICT(requester_id, email) DO NOTHING',
  );
  const deleteRequest = db.prepare('DELETE FROM friend_requests WHERE requester_id = ? AND email = ?');
  const insertFriendship = db.prepare('INSERT INTO friendships VALUES (?, ?, ?) ON CONFLICT DO NOTHING');
  const deleteFriendship = db.prepare(
    'DELETE FROM friendships WHERE (account_id = ? AND friend_id = ?) OR (account_id = ? AND friend_id = ?)',
  );
  const friendsOf = db.prepare(`
    SELECT accounts.id AS accountId, accounts.name, accounts.email
    FROM friendships JOIN accounts ON accounts.id = friendships.friend_id
    WHERE friendships.account_id = ? ORDER BY friendships.created_at, accounts.id
  `);
  // The compass keeps the chosen values as JSON text, a list of value IDs.
  const valueIdsOf = db.prepare(`
    SELECT value FROM accounts, json_each(json_extract(compass_data, '$."${CORE_STORAGE_KEY}"'))
    WHERE accounts.id = ? ORDER BY key
  `);
  // Check-ins are kept by day, each as an object; each day is made valid as it is read.
  const checkInsOf = db.prepare(`
    SELECT value FROM accounts, json_each(json_extract(compass_data, '$."${CHECK_INS_STORAGE_KEY}"'))
    WHERE accounts.id = ?
  `);
  // Notes are kept by value ID; each is made valid as it is read.
  const notesOf = db.prepare(`
    SELECT key, value FROM accounts, json_each(json_extract(compass_data, '$."${NOTES_STORAGE_KEY}"'))
    WHERE accounts.id = ?
  `);
  const incomingFor = db.prepare(`
    SELECT accounts.id AS accountId, accounts.name, accounts.email
    FROM friend_requests JOIN accounts ON accounts.id = friend_requests.requester_id
    WHERE friend_requests.email = ? ORDER BY friend_requests.created_at, accounts.id
  `);
  const incomingCount = db.prepare('SELECT count(*) AS count FROM friend_requests WHERE email = ?');
  const outgoingFrom = db.prepare(
    'SELECT email FROM friend_requests WHERE requester_id = ? ORDER BY created_at, email',
  );

  // Every account asked about here exists: it comes from a session, or from a request or friendship that its
  // account's removal would have removed too.
  const emailFor = (accountId: number): string => (emailOf.get(accountId) as { email: string }).email;

  const valueIdsOfAccount = (accountId: number): string[] =>
    (valueIdsOf.all(accountId) as { value: string }[]).map(({ value }) => value);

  function befriend(a: number, b: number): void {
    const now = Date.now();
    insertFriendship.run(a, b, now);
    insertFriendship.run(b, a, now);
    deleteRequest.run(a, emailFor(b));
    deleteRequest.run(b, emailFor(a));
  }

  return {
    /** Asks the account with this email, now or once it exists, to be friends; friends at once if it asked too. */
    request(accountId: number, email: string): FriendRequestOutcome | FriendRequestRefusal {
      if (email === emailFor(accountId)) return 'own-email';
      const other = accountIdOf.get(email) as { id: number } | undefined;
      if (other && isFriend.get(accountId, other.id)) return 'already-friends';
      if (other && hasRequest.get(other.id, emailFor(accountId))) {
        befriend(accountId, other.id);
        return 'friends';
      }
      const { count } = pendingCount.get(accountId) as { count: number };
      if (count >= MAX_PENDING_REQUESTS && !hasRequest.get(accountId, email)) return 'too-many-requests';
      insertRequest.run(accountId, email, Date.now());
      return 'requested';
    },
    /** Accepts a request from `requesterId`; false if there is none. */
    accept(accountId: number, requesterId: number): boolean {
      if (!hasRequest.get(requesterId, emailFor(accountId))) return false;
      befriend(accountId, requesterId);
      return true;
    },
    /** Turns down a request from `requesterId`, if there is one. */
    decline(accountId: number, requesterId: number): void {
      deleteRequest.run(requesterId, emailFor(accountId));
    },
    /** Takes back a request to `email`, if there is one. */
    cancel(accountId: number, email: string): void {
      deleteRequest.run(accountId, email);
    },
    /** Ends a friendship, for both friends. */
    remove(accountId: number, friendId: number): void {
      deleteFriendship.run(accountId, friendId, friendId, accountId);
    },
    /** How many people are asking the account to be friends. */
    incomingCount(accountId: number): number {
      return (incomingCount.get(emailFor(accountId)) as { count: number }).count;
    },
    overview(accountId: number): FriendsOverview {
      const ownValueIds = new Set(valueIdsOfAccount(accountId));
      const friends: Friend[] = friendsOf
        .all(accountId)
        .map(toPerson)
        .map((friend) => {
          const valueIds = valueIdsOfAccount(friend.accountId);
          const days = (checkInsOf.all(friend.accountId) as { value: string }[]).map(({ value }) =>
            toDayCheckIn(JSON.parse(value)),
          );
          // Only what they wrote about values both friends hold is shared.
          const notes = Object.fromEntries(
            (notesOf.all(friend.accountId) as { key: string; value: string }[])
              .filter(({ key }) => ownValueIds.has(key) && valueIds.includes(key))
              .map(({ key, value }) => [key, toNote(JSON.parse(value), key)]),
          );
          return { ...friend, valueIds, averages: areaAverages(days, valueIds), notes };
        });
      return {
        friends,
        incoming: incomingFor.all(emailFor(accountId)).map(toPerson),
        outgoing: (outgoingFrom.all(accountId) as { email: string }[]).map(({ email }) => email),
      };
    },
  };
}

export type FriendStore = ReturnType<typeof createFriendStore>;
