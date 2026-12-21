import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  ACTIVE_FOCUS_STORAGE_KEY, clearActiveFocusSession, computeElapsedFocusMinutes, computeNextEmaMultiplier,
  createActiveFocusSession, formatFocusCountdown, loadActiveFocusSession, pauseFocusSession, resumeFocusSession,
  saveActiveFocusSession, type KeyValueStorage,
} from '../engine/focusTimer';
import { createCourse } from './courses';
import { createRaquoDatabase, type RaquoDatabase } from './database';
import { completeFocusSession, detectInterruptedFocusSession, logPartialFocusProgress } from './focusSessions';
import { createQuickTask } from './tasks';

function makeMemoryStorage(): KeyValueStorage & { dump: () => Record<string, string> } {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
    dump: () => Object.fromEntries(map.entries()),
  };
}

describe('Focus Timer engine, partial progress, EMA, and crash recovery (US-11 T-11.1)', () => {
  let db: RaquoDatabase;
  beforeEach(() => {
    db = createRaquoDatabase(`raquo-focus-${Math.random().toString(36).slice(2)}`, { indexedDB: new IDBFactory(), IDBKeyRange });
  });
  afterEach(async () => { db.close(); await db.delete(); });

  it('Scenario 1: derives 20m across backgrounding, logs partial progress, and floors remaining_minutes at 0', async () => {
    const startIso = '2026-12-21T14:00:00.000Z';
    const returnIso = '2026-12-21T14:20:00.000Z';
    const task = await createQuickTask(db, { title: 'Physics Problem Set 2', est_minutes: 35 }, startIso);
    const session = createActiveFocusSession({ taskId: task.id, plannedMinutes: 35, startedAt: startIso });

    const elapsed = computeElapsedFocusMinutes(session, returnIso);
    expect(elapsed).toBe(20);
    const first = await logPartialFocusProgress(db, { taskId: task.id, elapsedMinutes: elapsed, nowIso: returnIso });
    expect(first.task).toMatchObject({ remaining_minutes: 15, actual_minutes: 20, status: 'open' });
    expect(first.event).toMatchObject({ task_id: task.id, action: 'partial', minutes_logged: 20 });

    const second = await logPartialFocusProgress(db, { taskId: task.id, elapsedMinutes: 30, nowIso: '2026-12-21T14:50:00.000Z' });
    expect(second.task).toMatchObject({ remaining_minutes: 0, actual_minutes: 50 });
  });

  it('excludes pause intervals and updates per-course EMA multiplier clamped to [0.75, 2.0] on completion', async () => {
    const startIso = '2026-12-21T14:00:00.000Z';
    const course = await createCourse(db, { code: 'PHYS101', name: 'Physics' }, startIso);
    const task = await createQuickTask(db, { title: 'Optics set', course_id: course.id, est_minutes: 30 }, startIso);

    let session = createActiveFocusSession({ taskId: task.id, plannedMinutes: 30, startedAt: startIso });
    session = pauseFocusSession(session, '2026-12-21T14:15:00.000Z');
    session = resumeFocusSession(session, '2026-12-21T14:25:00.000Z');
    const elapsed = computeElapsedFocusMinutes(session, '2026-12-21T14:55:00.000Z');
    expect(elapsed).toBe(45);

    const done = await completeFocusSession(db, { taskId: task.id, elapsedMinutes: elapsed, nowIso: '2026-12-21T14:55:00.000Z' });
    expect(done.task).toMatchObject({ status: 'done', remaining_minutes: 0, actual_minutes: 45 });
    expect(done.event).toMatchObject({ action: 'completed', minutes_logged: 45 });
    expect(done.course?.ema_time_multiplier).toBeCloseTo(1.15, 6);
    expect(computeNextEmaMultiplier(0.75, 5, 60)).toBe(0.75);
    expect(computeNextEmaMultiplier(1.9, 180, 30)).toBe(2.0);
  });

  it('Scenario 2: detects unfinished session after OS kill without storing PII title and auto-cleans closed tasks', async () => {
    const startIso = '2026-12-21T14:00:00.000Z';
    const relaunchIso = '2026-12-21T14:23:00.000Z';
    const storage = makeMemoryStorage();
    const task = await createQuickTask(db, { title: 'Essay Outline', est_minutes: 40 }, startIso);
    saveActiveFocusSession(createActiveFocusSession({ taskId: task.id, plannedMinutes: 40, startedAt: startIso }), storage);

    expect(storage.dump()[ACTIVE_FOCUS_STORAGE_KEY]).not.toContain('Essay Outline');
    const prompt = await detectInterruptedFocusSession(db, { nowIso: relaunchIso, storage });
    expect(prompt?.task.title).toBe('Essay Outline');
    expect(prompt?.elapsedMinutes).toBe(23);

    await completeFocusSession(db, { taskId: task.id, elapsedMinutes: 23, nowIso: relaunchIso });
    expect(await detectInterruptedFocusSession(db, { nowIso: relaunchIso, storage })).toBeNull();
    expect(loadActiveFocusSession(storage)).toBeNull();

    storage.setItem(ACTIVE_FOCUS_STORAGE_KEY, '{bad-json');
    expect(loadActiveFocusSession(storage)).toBeNull();
    clearActiveFocusSession(storage);
  });

  it('rejects invalid timestamps, negative minutes, and closed tasks without leaking PII titles', async () => {
    const secret = 'Confidential Counseling Reflection';
    const task = await createQuickTask(db, { title: secret }, '2026-12-21T14:00:00.000Z');
    await expect(logPartialFocusProgress(db, { taskId: task.id, elapsedMinutes: -1, nowIso: '2026-12-21T14:10:00.000Z' })).rejects.toThrow(RangeError);
    await expect(completeFocusSession(db, { taskId: task.id, elapsedMinutes: 10, nowIso: '2026-12-21T14:10:00+08:00' })).rejects.toThrow(RangeError);
    await completeFocusSession(db, { taskId: task.id, elapsedMinutes: 10, nowIso: '2026-12-21T14:10:00.000Z' });
    try {
      await logPartialFocusProgress(db, { taskId: task.id, elapsedMinutes: 5, nowIso: '2026-12-21T14:15:00.000Z' });
      expect.unreachable('Expected closed task progress to reject');
    } catch (err) {
      expect((err as Error).message).not.toContain(secret);
    }
  });

  it('formats focus countdown cleanly across sub-second, minute, and hour boundaries', () => {
    expect(formatFocusCountdown(0)).toBe('00:00');
    expect(formatFocusCountdown(-5000)).toBe('00:00');
    expect(formatFocusCountdown(1)).toBe('00:01');
    expect(formatFocusCountdown(65_000)).toBe('01:05');
    expect(formatFocusCountdown(3_661_000)).toBe('1:01:01');
  });
});
