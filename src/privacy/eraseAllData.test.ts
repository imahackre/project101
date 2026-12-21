import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRaquoDatabase, ensureUserSettings, type RaquoDatabase } from '../db/database';
import { saveFixedBlock } from '../db/fixedBlocks';
import { upsertNightlyReflection } from '../db/integrity';
import { createQuickTask } from '../db/tasks';
import { createActiveFocusSession, saveActiveFocusSession, type KeyValueStorage } from '../engine/focusTimer';
import {
  advanceEraseStep, cancelEraseStep, ERASE_STEP_1_MESSAGE, ERASE_STEP_2_MESSAGE,
  eraseAllLocalData, type CacheStorageLike, type ClearableStorage,
} from './eraseAllData';
import { diagnosticLogger } from './safeLogger';

function makeMockStorage(initial: Record<string, string> = {}): KeyValueStorage & ClearableStorage & { dump(): Record<string, string> } {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
    clear: () => { map.clear(); },
    dump: () => Object.fromEntries(map.entries()),
  };
}

function makeMockCaches(names: string[]): CacheStorageLike & { remaining(): string[] } {
  const set = new Set(names);
  return {
    keys: async () => [...set],
    delete: async (name) => set.delete(name),
    remaining: () => [...set],
  };
}

describe('Two-step Erase All Data control (SEC-03 T-03.1)', () => {
  let idb: IDBFactory;
  let dbName: string;
  let db: RaquoDatabase;

  beforeEach(async () => {
    idb = new IDBFactory();
    dbName = `raquo-erase-${Math.random().toString(36).slice(2)}`;
    db = createRaquoDatabase(dbName, { indexedDB: idb, IDBKeyRange });
    await ensureUserSettings(db, '2026-12-21T08:00:00.000Z');
  });

  afterEach(async () => { db.close(); await db.delete(); });

  it('Scenario 1: wipes IndexedDB (12 tasks, 5 blocks, 4 reflections), storages, and SW caches and reopens cleanly into US-01', async () => {
    await db.user_settings.update(1, { onboarding_completed: 1, target_bedtime: '22:30' });
    for (let i = 1; i <= 12; i += 1) {
      await createQuickTask(db, { title: `Task ${i}` }, '2026-12-21T09:00:00.000Z');
    }
    for (let d = 0; d < 5; d += 1) {
      await saveFixedBlock(db, {
        title: `Class ${d + 1}`, block_type: 'class', day_of_week: d as 0 | 1 | 2 | 3 | 4,
        start_time: '10:00', end_time: '11:30', location_tag: 'campus',
      });
    }
    for (let r = 1; r <= 4; r += 1) {
      await upsertNightlyReflection(db, {
        reflection_date: `2026-12-1${r}`, blocker_reason: 'on_track', tasks_completed: 3, focus_minutes: 60,
      });
    }
    const localStore = makeMockStorage();
    saveActiveFocusSession(createActiveFocusSession({ taskId: 1, plannedMinutes: 25, startedAt: '2026-12-21T09:10:00.000Z' }), localStore);
    const sessionStore = makeMockStorage({ 'raquo:temp': '1' });
    const cacheStore = makeMockCaches(['workbox-precache-v2', 'raquo-assets']);

    const s1 = advanceEraseStep('idle');
    const s2 = advanceEraseStep(s1);
    const erasing = advanceEraseStep(s2);
    expect([s1, s2, erasing]).toEqual(['step1', 'step2', 'erasing']);

    const report = await eraseAllLocalData({
      confirmedBothSteps: true, database: db,
      localStorage: localStore, sessionStorage: sessionStore, caches: cacheStore,
    });
    expect(report.databaseDeleted).toBe(true);
    expect(report.localStorageCleared).toBe(true);
    expect(report.sessionStorageCleared).toBe(true);
    expect(report.deletedCacheNames.sort()).toEqual(['raquo-assets', 'workbox-precache-v2']);
    expect(localStore.dump()).toEqual({});
    expect(sessionStore.dump()).toEqual({});
    expect(cacheStore.remaining()).toEqual([]);

    const freshDb = createRaquoDatabase(dbName, { indexedDB: idb, IDBKeyRange });
    const freshSettings = await ensureUserSettings(freshDb, '2026-12-21T10:00:00.000Z');
    expect(freshSettings.onboarding_completed).toBe(0);
    expect(await freshDb.tasks.count()).toBe(0);
    expect(await freshDb.fixed_blocks.count()).toBe(0);
    expect(await freshDb.nightly_reflections.count()).toBe(0);
    freshDb.close();
  });

  it('Scenario 2: canceling at Step 1 or Step 2 leaves all records, storage, and caches untouched', async () => {
    await db.user_settings.update(1, { onboarding_completed: 1 });
    await createQuickTask(db, { title: 'Keep this task' }, '2026-12-21T09:00:00.000Z');
    await saveFixedBlock(db, {
      title: 'CS215', block_type: 'class', day_of_week: 0, start_time: '10:00', end_time: '11:30', location_tag: 'campus',
    });
    const localStore = makeMockStorage({ 'raquo:pref': 'keep' });
    const sessionStore = makeMockStorage({ 'raquo:session': 'keep' });
    const cacheStore = makeMockCaches(['workbox-precache-v2']);

    expect(cancelEraseStep()).toBe('idle');
    expect(advanceEraseStep('step1')).toBe('step2');
    expect(cancelEraseStep()).toBe('idle');

    await expect(eraseAllLocalData({
      confirmedBothSteps: false, database: db,
      localStorage: localStore, sessionStorage: sessionStore, caches: cacheStore,
    })).rejects.toThrow('Two-step confirmation is required before erasing data');

    expect((await db.user_settings.get(1))?.onboarding_completed).toBe(1);
    expect(await db.tasks.count()).toBe(1);
    expect(await db.fixed_blocks.count()).toBe(1);
    expect(localStore.dump()).toEqual({ 'raquo:pref': 'keep' });
    expect(sessionStore.dump()).toEqual({ 'raquo:session': 'keep' });
    expect(cacheStore.remaining()).toEqual(['workbox-precache-v2']);
  });

  it('tolerates restricted storage APIs, clears diagnostic logs, and uses neutral data-safety wording', async () => {
    diagnosticLogger.logError(new Error('DB_READ_ERR'), 'db', 'ERASE_PRE_TEST');
    expect(diagnosticLogger.getEntries().length).toBeGreaterThan(0);

    const throwingStore: ClearableStorage = { clear() { throw new Error('SecurityError'); } };
    const throwingCaches: CacheStorageLike = {
      keys: async () => { throw new Error('SecurityError'); },
      delete: async () => false,
    };
    const report = await eraseAllLocalData({
      confirmedBothSteps: true, database: db,
      localStorage: throwingStore, sessionStorage: null, caches: throwingCaches,
    });
    expect(report).toEqual({
      databaseDeleted: true, localStorageCleared: false, sessionStorageCleared: false, deletedCacheNames: [],
    });
    expect(diagnosticLogger.getEntries()).toEqual([]);
    expect(ERASE_STEP_1_MESSAGE.toLowerCase()).toContain('cannot be undone');
    expect(ERASE_STEP_2_MESSAGE.toLowerCase()).not.toContain('streak');
  });
});
