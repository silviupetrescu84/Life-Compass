import { COMPASS_STORAGE_KEYS, type CompassData } from '../shared/compass-data';
import { createJsonStorage, type KeyValueStorage } from '../shared/storage';

// The compass someone builds before signing in lives in this device's storage, under the same keys
// and format an account uses, so it can move into an account as it is.

/** The compass kept on this device; blocked storage or malformed entries read as nothing. */
export function readDeviceCompass(storage: KeyValueStorage | undefined): CompassData {
  const store = createJsonStorage(storage);
  const data: CompassData = {};
  for (const key of COMPASS_STORAGE_KEYS) {
    const value = store.read(key);
    if (value !== undefined) data[key] = JSON.stringify(value);
  }
  return data;
}

/** Removes the compass from this device, such as once it is saved to an account. */
export function clearDeviceCompass(storage: KeyValueStorage | undefined): void {
  const store = createJsonStorage(storage);
  for (const key of COMPASS_STORAGE_KEYS) store.remove(key);
}
