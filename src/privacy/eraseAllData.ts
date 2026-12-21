import type { RaquoDatabase } from '../db/database';
import { diagnosticLogger } from './safeLogger';

export type EraseConfirmationStep = 'idle' | 'step1' | 'step2' | 'erasing';

export const ERASE_STEP_1_MESSAGE =
  'This deletes all local tasks, schedules, and settings from this browser or device and cannot be undone.';
export const ERASE_STEP_2_MESSAGE =
  'Final check: permanently erase all local Raquo data, browser storage, and offline caches on this device?';

export interface ClearableStorage {
  clear(): void;
}

export interface CacheStorageLike {
  keys(): Promise<string[]>;
  delete(cacheName: string): Promise<boolean>;
}

export interface EraseAllDataOptions {
  confirmedBothSteps: boolean;
  database: Pick<RaquoDatabase, 'close' | 'delete'>;
  localStorage?: ClearableStorage | null;
  sessionStorage?: ClearableStorage | null;
  caches?: CacheStorageLike | null;
}

export interface EraseAllDataReport {
  databaseDeleted: boolean;
  localStorageCleared: boolean;
  sessionStorageCleared: boolean;
  deletedCacheNames: string[];
}

export function advanceEraseStep(step: EraseConfirmationStep): EraseConfirmationStep {
  if (step === 'idle') return 'step1';
  if (step === 'step1') return 'step2';
  return 'erasing';
}

export function cancelEraseStep(): EraseConfirmationStep {
  return 'idle';
}

function resolveGlobalStorage(key: 'localStorage' | 'sessionStorage'): ClearableStorage | null {
  try {
    if (typeof globalThis === 'undefined' || !(key in globalThis)) return null;
    const candidate = globalThis[key];
    return candidate && typeof candidate.clear === 'function' ? candidate : null;
  } catch {
    return null;
  }
}

function resolveGlobalCaches(): CacheStorageLike | null {
  try {
    if (typeof globalThis === 'undefined' || !('caches' in globalThis)) return null;
    const candidate = globalThis.caches;
    return candidate && typeof candidate.keys === 'function' && typeof candidate.delete === 'function'
      ? candidate
      : null;
  } catch {
    return null;
  }
}

/**
 * Deletes Dexie IndexedDB, clears localStorage/sessionStorage, purges Service Worker caches,
 * and clears in-memory diagnostic logs after explicit two-step confirmation (SEC-03, RA 10173).
 */
export async function eraseAllLocalData(options: EraseAllDataOptions): Promise<EraseAllDataReport> {
  if (!options.confirmedBothSteps) {
    throw new Error('Two-step confirmation is required before erasing data');
  }

  options.database.close();
  await options.database.delete();

  let localStorageCleared = false;
  const localStore = options.localStorage === undefined ? resolveGlobalStorage('localStorage') : options.localStorage;
  if (localStore) {
    try { localStore.clear(); localStorageCleared = true; } catch { /* ignore restricted storage errors */ }
  }

  let sessionStorageCleared = false;
  const sessionStore = options.sessionStorage === undefined ? resolveGlobalStorage('sessionStorage') : options.sessionStorage;
  if (sessionStore) {
    try { sessionStore.clear(); sessionStorageCleared = true; } catch { /* ignore restricted storage errors */ }
  }

  const deletedCacheNames: string[] = [];
  const cacheStore = options.caches === undefined ? resolveGlobalCaches() : options.caches;
  if (cacheStore) {
    try {
      const names = await cacheStore.keys();
      await Promise.all(names.map(async (name) => {
        if (await cacheStore.delete(name)) deletedCacheNames.push(name);
      }));
    } catch { /* ignore restricted cache storage errors */ }
  }

  diagnosticLogger.clear();
  return { databaseDeleted: true, localStorageCleared, sessionStorageCleared, deletedCacheNames };
}
