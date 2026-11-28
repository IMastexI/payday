import { del, get, set } from 'idb-keyval';
import type { StateStorage } from 'zustand/middleware';

/** IndexedDB-backed persistence for the local-first Zustand store. */
export const idbStateStorage: StateStorage = {
  async getItem(name) {
    return (await get<string>(name)) ?? null;
  },
  async setItem(name, value) {
    await set(name, value);
  },
  async removeItem(name) {
    await del(name);
  },
};

/**
 * Asks the browser to keep IndexedDB around when storage runs low. Browsers
 * may ignore this, and Android/Electron already treat app storage as durable.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) return false;
  try {
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

