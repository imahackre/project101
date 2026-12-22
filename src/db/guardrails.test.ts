import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildGuardedNowDeck, computeContinuousHighFocusMinutes } from '../engine/guardrails';
import { createRaquoDatabase, type RaquoDatabase } from './database';
import { completeFocusSession, logPartialFocusProgress } from './focusSessions';
import { listTodayTaskEvents, logRecoveryBreak, startTaskWithOverride } from './guardrails';
import { createQuickTask } from './tasks';

describe('Bedtime protection and cognitive recovery guardrails (US-08 T-08.1)', () => {
  let db: RaquoDatabase;
  beforeEach(() => {
    db = createRaquoDatabase(`raquo-guard-${Math.random().toString(36).slice(2)}`, { indexedDB: new IDBFactory(), IDBKeyRange });
  });
  afterEach(async () => { db.close(); await db.delete(); });

  it('Scenario 1: suppresses high-energy study and puts Nightly Reset at Card 1 within 60m of bedtime', async () => {
    const tHigh = await createQuickTask(db, { title: 'Real Analysis Proofs', energy_level: 'high', domain: 'study' }, '2026-12-21T10:00:00.000Z');
    const tErrand = await createQuickTask(db, { title: 'Pack bag for tomorrow', energy_level: 'low', domain: 'errand', est_minutes: 10 }, '2026-12-21T10:00:00.000Z');
    const tasks = [tHigh, tErrand];

    const lateDeck = buildGuardedNowDeck({ tasks, events: [], nowIso: '2026-12-21T22:45:00.000Z', timeZone: 'UTC', targetBedtime: '23:30', energy: 'high', contextTag: 'campus', availableMinutes: 45 });
    expect(lateDeck.guardrailCard).toMatchObject({ kind: 'nightly_reset', title: 'Nightly Reset' });
    expect(lateDeck.taskCards.map((c) => c.task.id)).toEqual([tErrand.id]);

    const earlyDeck = buildGuardedNowDeck({ tasks, events: [], nowIso: '2026-12-21T22:29:00.000Z', timeZone: 'UTC', targetBedtime: '23:30', energy: 'high', contextTag: 'campus', availableMinutes: 60 });
    expect(earlyDeck.guardrailCard).toBeNull();
    expect(earlyDeck.taskCards.some((c) => c.task.id === tHigh.id)).toBe(true);

    const postMidnight = buildGuardedNowDeck({ tasks, events: [], nowIso: '2026-12-21T23:45:00.000Z', timeZone: 'UTC', targetBedtime: '00:30', energy: 'high', contextTag: 'campus', availableMinutes: 45 });
    expect(postMidnight.state.bedtimeActive).toBe(true);

    // Pre-midnight bedtime (23:30) stays protected after midnight (00:15, 03:00) until 07:00 wake anchor
    const pastMidnight0015 = buildGuardedNowDeck({
      tasks, events: [], nowIso: '2026-12-22T00:15:00.000Z', timeZone: 'UTC',
      targetBedtime: '23:30', anchorWakeEarliest: '07:00', energy: 'high', contextTag: 'campus', availableMinutes: 45,
    });
    expect(pastMidnight0015.state.bedtimeActive).toBe(true);
    expect(pastMidnight0015.guardrailCard?.kind).toBe('nightly_reset');
    expect(pastMidnight0015.taskCards.map((c) => c.task.id)).toEqual([tErrand.id]);

    const pastMidnight0300 = buildGuardedNowDeck({
      tasks, events: [], nowIso: '2026-12-22T03:00:00.000Z', timeZone: 'UTC',
      targetBedtime: '23:30', anchorWakeEarliest: '07:00', energy: 'high', contextTag: 'campus', availableMinutes: 45,
    });
    expect(pastMidnight0300.state.bedtimeActive).toBe(true);

    const morningWake = buildGuardedNowDeck({
      tasks, events: [], nowIso: '2026-12-22T07:00:00.000Z', timeZone: 'UTC',
      targetBedtime: '23:30', anchorWakeEarliest: '07:00', energy: 'high', contextTag: 'campus', availableMinutes: 60,
    });
    expect(morningWake.state.bedtimeActive).toBe(false);
    expect(morningWake.guardrailCard).toBeNull();
    expect(morningWake.taskCards.some((c) => c.task.id === tHigh.id)).toBe(true);
  });

  it('injects 10-15m Recovery Break after >=45m continuous high focus and resets after logged break or idle gap', async () => {
    const t1 = await createQuickTask(db, { title: 'Algorithms Set 1', energy_level: 'high', est_minutes: 30 }, '2026-12-21T13:00:00.000Z');
    const t2 = await createQuickTask(db, { title: 'Algorithms Set 2', energy_level: 'high', est_minutes: 40 }, '2026-12-21T13:00:00.000Z');
    await completeFocusSession(db, { taskId: t1.id, elapsedMinutes: 25, nowIso: '2026-12-21T14:25:00.000Z' });
    await logPartialFocusProgress(db, { taskId: t2.id, elapsedMinutes: 20, nowIso: '2026-12-21T14:46:00.000Z' });

    const allTasks = await db.tasks.toArray();
    const events = await listTodayTaskEvents(db, '2026-12-21T14:47:00.000Z', 'UTC');
    const deck = buildGuardedNowDeck({
      tasks: [t2], allTasks, events, nowIso: '2026-12-21T14:47:00.000Z', timeZone: 'UTC',
      targetBedtime: '23:30', energy: 'high', contextTag: 'campus', availableMinutes: 45,
    });
    expect(deck.state.continuousHighFocusMinutes).toBe(45);
    expect(deck.guardrailCard?.title).toBe('10-15m Recovery Break');
    expect(deck.taskCards).toEqual([]);

    expect(computeContinuousHighFocusMinutes({ events, tasks: allTasks, nowIso: '2026-12-21T15:05:00.000Z', timeZone: 'UTC' })).toBe(0);

    await logRecoveryBreak(db, { minutes: 10, nowIso: '2026-12-21T14:56:00.000Z' });
    const afterBreak = buildGuardedNowDeck({
      tasks: [t2], allTasks, events: await listTodayTaskEvents(db, '2026-12-21T14:57:00.000Z', 'UTC'),
      nowIso: '2026-12-21T14:57:00.000Z', timeZone: 'UTC', targetBedtime: '23:30',
      energy: 'high', contextTag: 'campus', availableMinutes: 45,
    });
    expect(afterBreak.guardrailCard).toBeNull();
    expect(afterBreak.taskCards.map((c) => c.task.id)).toEqual([t2.id]);
  });

  it('Scenario 2: allows Backlog manual override on high-focus tasks and logs override + started events', async () => {
    const highTask = await createQuickTask(db, { title: 'Physics Problem Set', energy_level: 'high', domain: 'study' }, '2026-12-21T14:00:00.000Z');
    const ov = await startTaskWithOverride(db, highTask.id, { guardrailActive: true, nowIso: '2026-12-21T14:50:00.000Z' });
    expect(ov.overrideEvent).toMatchObject({ task_id: highTask.id, event_category: 'task', action: 'override', minutes_logged: 0 });
    expect(ov.startedEvent).toMatchObject({ task_id: highTask.id, event_category: 'task', action: 'started', minutes_logged: 0 });

    const normal = await startTaskWithOverride(db, highTask.id, { guardrailActive: false, nowIso: '2026-12-21T15:10:00.000Z' });
    expect(normal.overrideEvent).toBeNull();
    expect(normal.startedEvent.action).toBe('started');
  });

  it('prioritizes Nightly Reset over Recovery Break and rejects invalid inputs without leaking PII', async () => {
    const secret = 'Confidential Advisor Notes';
    const highTask = await createQuickTask(db, { title: secret, energy_level: 'high', domain: 'study' }, '2026-12-21T20:00:00.000Z');
    await logPartialFocusProgress(db, { taskId: highTask.id, elapsedMinutes: 50, nowIso: '2026-12-21T22:45:00.000Z' });
    const both = buildGuardedNowDeck({
      tasks: [highTask], events: await listTodayTaskEvents(db, '2026-12-21T22:46:00.000Z', 'UTC'),
      nowIso: '2026-12-21T22:46:00.000Z', timeZone: 'UTC', targetBedtime: '23:30',
      energy: 'high', contextTag: 'campus', availableMinutes: 40,
    });
    expect(both.state.bedtimeActive).toBe(true);
    expect(both.state.recoveryActive).toBe(true);
    expect(both.guardrailCard?.kind).toBe('nightly_reset');

    await expect(logRecoveryBreak(db, { minutes: 0, nowIso: '2026-12-21T22:46:00.000Z' })).rejects.toThrow(RangeError);
    await completeFocusSession(db, { taskId: highTask.id, elapsedMinutes: 5, nowIso: '2026-12-21T22:50:00.000Z' });
    try {
      await startTaskWithOverride(db, highTask.id, { guardrailActive: true, nowIso: '2026-12-21T22:51:00.000Z' });
      expect.unreachable('Expected closed task start to reject');
    } catch (err) {
      expect((err as Error).message).not.toContain(secret);
    }
  });
});
