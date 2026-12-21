import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_SLEEP_ANCHORS } from '../engine/sleepAnchors';
import { rankNowCards } from '../engine/triage';
import { createRaquoDatabase, type RaquoDatabase } from './database';
import { completeFocusSession, logPartialFocusProgress } from './focusSessions';
import {
  completeOnboardingContext, hasCompletedFirstFocusBlock, validateOnboardingContext,
} from './onboarding';
import { completeTask, startTaskAction } from './taskActions';
import { createQuickTask } from './tasks';
import { saveSleepAnchors } from './userSettings';

const NOW = '2026-12-21T14:00:00.000Z';

describe('Onboarding Step 2 context completion and focus-unlock detector (US-02 T-02.1)', () => {
  let db: RaquoDatabase;
  beforeEach(() => {
    db = createRaquoDatabase(`raquo-onb-${Math.random().toString(36).slice(2)}`, { indexedDB: new IDBFactory(), IDBKeyRange });
  });
  afterEach(async () => { db.close(); await db.delete(); });

  it('Scenario 1: preserves Step 1 sleep anchors, sets onboarding_completed=1, and surfaces task as Now Card 1', async () => {
    await saveSleepAnchors(db, { ...DEFAULT_SLEEP_ANCHORS, target_bedtime: '23:00' }, NOW);
    const res = await completeOnboardingContext(db, {
      nextClass: null,
      tasks: [{ title: 'Read CS201 Chapter 4' }],
      timeZone: 'Asia/Manila',
      nowIso: NOW,
    });
    expect(res.settings).toMatchObject({ id: 1, target_bedtime: '23:00', onboarding_completed: 1 });
    expect(res.addedBlock).toBeNull();
    expect(res.addedTasks).toHaveLength(1);
    expect(res.addedTasks[0]).toMatchObject({ title: 'Read CS201 Chapter 4', est_minutes: 30, context_tag: 'any', status: 'open' });

    const cards = rankNowCards({
      tasks: await db.tasks.toArray(), nowIso: NOW, energy: 'medium', contextTag: 'campus', availableMinutes: 45,
    });
    expect(cards[0]?.task.title).toBe('Read CS201 Chapter 4');
  });

  it('Scenario 2: Skip for now sets onboarding_completed=1 cleanly with zero blocks and zero tasks', async () => {
    const res = await completeOnboardingContext(db, {
      nextClass: { title: '   ', start_time: '10:00', end_time: '11:00' },
      tasks: [{ title: '' }, { title: '   ' }],
      timeZone: 'UTC',
      nowIso: NOW,
    });
    expect(res.settings.onboarding_completed).toBe(1);
    expect(res.addedBlock).toBeNull();
    expect(res.addedTasks).toEqual([]);
    expect(await db.fixed_blocks.count()).toBe(0);
    expect(await db.tasks.count()).toBe(0);
  });

  it('stores optional today class on the local timezone day_of_week and adds up to 2 starter tasks', async () => {
    const boundaryIso = '2026-12-22T01:00:00.000Z';
    const la = await completeOnboardingContext(db, {
      nextClass: { title: 'CS215 Lecture', start_time: '10:00', end_time: '11:30' },
      tasks: [{ title: 'Sketch lab plan' }, { title: 'Reply to advisor', domain: 'errand', est_minutes: 15 }],
      timeZone: 'America/Los_Angeles',
      nowIso: boundaryIso,
    });
    expect(la.addedBlock).toMatchObject({ title: 'CS215 Lecture', block_type: 'class', day_of_week: 0, location_tag: 'campus' });
    expect(la.addedTasks).toHaveLength(2);

    const mnDb = createRaquoDatabase(`raquo-onb-mn-${Math.random().toString(36).slice(2)}`, { indexedDB: new IDBFactory(), IDBKeyRange });
    try {
      const mn = await completeOnboardingContext(mnDb, {
        nextClass: { title: 'Physics Lab', start_time: '13:00', end_time: '14:30' },
        tasks: [],
        timeZone: 'Asia/Manila',
        nowIso: boundaryIso,
      });
      expect(mn.addedBlock?.day_of_week).toBe(1);
    } finally { mnDb.close(); await mnDb.delete(); }
  });

  it('rejects invalid class times, >2 tasks, and non-UTC timestamps atomically without leaking PII titles', async () => {
    const secret = 'Private Therapy Intake';
    expect(validateOnboardingContext({
      nextClass: { title: secret, start_time: '11:00', end_time: '10:00' },
      tasks: [{ title: 'A' }, { title: 'B' }, { title: 'C' }],
    })).toMatchObject({ nextClass: { end_time: 'End time must be after start time' }, tasks: expect.any(String) });

    try {
      await completeOnboardingContext(db, {
        nextClass: { title: secret, start_time: '11:00', end_time: '10:00' },
        tasks: [{ title: 'Should not write' }],
        timeZone: 'UTC',
        nowIso: NOW,
      });
      expect.unreachable('Expected invalid class times to reject');
    } catch (err) {
      expect((err as Error).message).not.toContain(secret);
    }
    expect(await db.fixed_blocks.count()).toBe(0);
    expect(await db.tasks.count()).toBe(0);
    expect(await db.user_settings.count()).toBe(0);
    await expect(completeOnboardingContext(db, { timeZone: 'UTC', nowIso: '2026-12-21T14:00:00+08:00' })).rejects.toThrow(RangeError);
  });

  it('detects first completed or partial focus block while ignoring quick card-only completions', async () => {
    expect(await hasCompletedFirstFocusBlock(db)).toBe(false);
    const t1 = await createQuickTask(db, { title: 'Quick check' }, NOW);
    await completeTask(db, t1.id, { nowIso: NOW });
    expect(await hasCompletedFirstFocusBlock(db)).toBe(false);

    const t2 = await createQuickTask(db, { title: 'Focus sprint' }, NOW);
    await logPartialFocusProgress(db, { taskId: t2.id, elapsedMinutes: 10, nowIso: NOW });
    expect(await hasCompletedFirstFocusBlock(db)).toBe(true);

    const db2 = createRaquoDatabase(`raquo-onb-f2-${Math.random().toString(36).slice(2)}`, { indexedDB: new IDBFactory(), IDBKeyRange });
    try {
      const t3 = await createQuickTask(db2, { title: 'Short focus finish' }, NOW);
      await startTaskAction(db2, t3.id, { nowIso: NOW });
      await completeFocusSession(db2, { taskId: t3.id, elapsedMinutes: 0, nowIso: NOW });
      expect(await hasCompletedFirstFocusBlock(db2)).toBe(true);
    } finally { db2.close(); await db2.delete(); }
  });
});
