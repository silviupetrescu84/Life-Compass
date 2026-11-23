import { statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, vi } from 'vitest';
import { openDatabase, passwordDigest } from '../../server/database';
import { withTempDirectory } from '../support/server';

test('creates a missing data directory, readable only by the server user', () =>
  withTempDirectory(async (directory) => {
    const filename = join(directory, 'nested', 'data', 'account.sqlite');
    const db = openDatabase(filename);
    try {
      expect(statSync(join(directory, 'nested')).mode & 0o777).toBe(0o700);
      expect(statSync(filename).mode & 0o777).toBe(0o600);
      const id = await db.createAccount('person@example.test', 'Compass!', 'Sam Rivers');
      expect(db.getAccount(id!)).toEqual({
        accountId: id,
        email: 'person@example.test',
        name: 'Sam Rivers',
        friendRequests: 0,
        data: {},
      });
    } finally {
      db.close();
    }
  }));

test('password digests depend on both the password and the salt', async () => {
  const salt = Buffer.alloc(16, 1);
  const digest = await passwordDigest('Compass!', salt);
  expect(digest).toHaveLength(64);
  expect(await passwordDigest('Compass!', salt)).toEqual(digest);
  expect(await passwordDigest('Compass?', salt)).not.toEqual(digest);
  expect(await passwordDigest('Compass!', Buffer.alloc(16, 2))).not.toEqual(digest);
});

test('a failed password hash rejects instead of hanging', async () => {
  vi.resetModules();
  vi.doMock('node:crypto', async (importOriginal) => ({
    ...(await importOriginal<typeof import('node:crypto')>()),
    scrypt: (...args: unknown[]) => (args.at(-1) as (error: Error) => void)(new Error('Out of memory')),
  }));
  try {
    const database = await import('../../server/database');
    await expect(database.passwordDigest('Compass!', Buffer.alloc(16))).rejects.toThrow('Out of memory');
  } finally {
    vi.doUnmock('node:crypto');
  }
});
