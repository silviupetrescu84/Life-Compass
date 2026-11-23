import { expect, test } from 'vitest';
import { clearDeviceCompass, readDeviceCompass } from '../../src/app/device-compass';
import {
  CHECK_INS_STORAGE_KEY,
  CORE_STORAGE_KEY,
  hasCompassData,
  NOTES_STORAGE_KEY,
  SELECTION_STORAGE_KEY,
} from '../../src/shared/compass-data';
import { blockedStorage, memoryStorage } from '../support/storage';

test('a compass has data once any value is chosen, any note written, or any day checked in', () => {
  expect(hasCompassData({})).toBe(false);
  expect(hasCompassData({ [SELECTION_STORAGE_KEY]: '[]', [CORE_STORAGE_KEY]: '[]' }), 'an empty selection').toBe(false);
  expect(hasCompassData({ [NOTES_STORAGE_KEY]: '{}' })).toBe(false);
  expect(hasCompassData({ [SELECTION_STORAGE_KEY]: 'null' })).toBe(false);
  expect(hasCompassData({ [SELECTION_STORAGE_KEY]: '{broken' }), 'malformed data').toBe(false);
  expect(hasCompassData({ [SELECTION_STORAGE_KEY]: '["love"]' })).toBe(true);
  expect(hasCompassData({ [NOTES_STORAGE_KEY]: '{"love":{"definition":"Care"}}' })).toBe(true);
  expect(hasCompassData({ [CHECK_INS_STORAGE_KEY]: '{"2026-11-21":{"love":5}}' }), 'check-ins alone').toBe(true);
  expect(hasCompassData({ [CHECK_INS_STORAGE_KEY]: '{}' })).toBe(false);
});

test('the device compass is read as stored, and cleared without touching anything else', () => {
  const storage = memoryStorage({
    [SELECTION_STORAGE_KEY]: '["love","trust"]',
    [NOTES_STORAGE_KEY]: '{"love":{"definition":"Care"}}',
    [CORE_STORAGE_KEY]: '{broken',
    'unrelated-key': 'keep',
  });
  expect(readDeviceCompass(storage), 'malformed entries read as nothing').toStrictEqual({
    [SELECTION_STORAGE_KEY]: '["love","trust"]',
    [NOTES_STORAGE_KEY]: '{"love":{"definition":"Care"}}',
  });
  clearDeviceCompass(storage);
  expect(readDeviceCompass(storage)).toStrictEqual({});
  expect(storage.getItem(CORE_STORAGE_KEY)).toBeNull();
  expect(storage.getItem('unrelated-key')).toBe('keep');
});

test('blocked or missing storage holds no device compass, and clearing it does not throw', () => {
  for (const storage of [blockedStorage(), undefined]) {
    expect(readDeviceCompass(storage)).toStrictEqual({});
    expect(() => clearDeviceCompass(storage)).not.toThrow();
  }
});
