import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { rankNowCards } from '../engine/triage';
import { createRaquoDatabase, type RaquoDatabase } from './database';
import {
  SNOOZE_DURATION_MINUTES,
  UNDO_WINDOW_MS,
  completeTask,
  listSnoozedOpenTasks,
  snoozeTask,
  startTaskAction,
  undoTaskAction,
  unsnoozeTask,
} from './taskActions';
import { createQuickTask, listEligibleOpenTasks } from './tasks';
import { recordTriageSession } from './triageSessions';

const NOW = '2026-12-21T08:00:00.000Z';
const TWO_HOURS_LATER = '2026-12-21T10:00:00.000Z';

describe('Now card actions, undo rollback, and snoozed backlog (US-10 T-10.1)', () => {
  let db: RaquoDatabase;
  beforeEach(() => {
    db = createRaquoDatabase(`raquo-actions-${Math.random().toString(36).slice(2)}`, {
      indexedDB: new IDBFactory(), IDBKeyRange,
    });
  });
  afterEach(async () => { db.close(); await db.delete(); });

  it('Scenario 1: Not Now snoozes Card 1 for 2h, promotes Card 2, and Undo restores Card 1 cleanly', async () => {
    expect([SNOOZE_DURATION_MINUTES, UNDO_WINDOW_MS]).toEqual([120, 5_000]);
    const session = await recordTriageSession(db, { energy_level: 'medium', context_tag: 'campus', available_minutes: 45 }, NOW);
    const lab = await createQuickTask(db, {
      title: 'Lab 3 pre-read', priority_weight: 'high', due_at: '2026-12-21T12:00:00.000Z', context_tag: 'campus',
    }, NOW);
    const cardsTask = await createQuickTask(db, {
      title: 'Buy index cards', domain: 'errand', priority_weight: 'medium', context_tag: 'any',
    }, NOW);

    const before = rankNowCards({
      tasks: await listEligibleOpenTasks(db, NOW), nowIso: NOW, energy: 'medium', contextTag: 'campus', availableMinutes: 45,
    });
    expect(before.map((c) => c.task.id)).toEqual([lab.id, cardsTask.id]);

    const res = await snoozeTask(db, lab.id, { sessionId: session.id, nowIso: NOW });
    expect(res.task.snoozed_until).toBe(TWO_HOURS_LATER);
    expect(res.event).toMatchObject({
      session_id: session.id, task_id: lab.id, event_category: 'task', action: 'snoozed', minutes_logged: 0, created_at: NOW,
    });

    const afterSnooze = rankNowCards({
      tasks: await listEligibleOpenTasks(db, NOW), nowIso: NOW, energy: 'medium', contextTag: 'campus', availableMinutes: 45,
    });
    expect(afterSnooze.map((c) => c.task.id)).toEqual([cardsTask.id]);

    const restored = await undoTaskAction(db, res.undo);
    expect(restored.snoozed_until).toBeNull();
    expect(await db.task_events.count()).toBe(0);
    const afterUndo = rankNowCards({
      tasks: await listEligibleOpenTasks(db, NOW), nowIso: NOW, energy: 'medium', contextTag: 'campus', availableMinutes: 45,
    });
    expect(afterUndo.map((c) => c.task.id)).toEqual([lab.id, cardsTask.id]);
  });

  it('AC 3: Done marks task completed with timestamp and Undo restores open status and removes event', async () => {
    const task = await createQuickTask(db, { title: 'Submit lab reflection' }, NOW);
    const res = await completeTask(db, task.id, { nowIso: NOW });
    expect(res.task).toMatchObject({ status: 'done', completed_at: NOW, snoozed_until: null });
    expect(res.event).toMatchObject({ task_id: task.id, action: 'completed', minutes_logged: 0, created_at: NOW });
    expect(await listEligibleOpenTasks(db, NOW)).toEqual([]);

    const restored = await undoTaskAction(db, res.undo);
    expect(restored).toMatchObject({ status: 'open', completed_at: null, snoozed_until: null });
    expect(await db.task_events.count()).toBe(0);
    expect((await listEligibleOpenTasks(db, NOW)).map((t) => t.id)).toEqual([task.id]);
  });

  it('Scenario 2: snoozing the last card empties the deck and exposes Backlog snoozed list with unsnooze', async () => {
    const second = await createQuickTask(db, { title: 'Later snooze' }, NOW);
    const first = await createQuickTask(db, { title: 'Earlier snooze' }, NOW);
    await snoozeTask(db, second.id, { nowIso: NOW, snoozeMinutes: 180 });
    await snoozeTask(db, first.id, { nowIso: NOW, snoozeMinutes: 120 });

    const eligible = await listEligibleOpenTasks(db, NOW);
    expect(eligible).toEqual([]);
    expect(rankNowCards({ tasks: eligible, nowIso: NOW, energy: 'medium', contextTag: 'any', availableMinutes: 30 })).toEqual([]);

    const snoozed = await listSnoozedOpenTasks(db, NOW);
    expect(snoozed.map((t) => t.id)).toEqual([first.id, second.id]);

    const woken = await unsnoozeTask(db, first.id);
    expect(woken.snoozed_until).toBeNull();
    expect((await listEligibleOpenTasks(db, NOW)).map((t) => t.id)).toEqual([first.id]);
    expect((await listSnoozedOpenTasks(db, NOW)).map((t) => t.id)).toEqual([second.id]);
  });

  it('logs started events and rejects invalid inputs or closed tasks without leaking PII titles', async () => {
    const secretTitle = 'Private Therapy Intake Notes';
    const task = await createQuickTask(db, { title: secretTitle }, NOW);
    const started = await startTaskAction(db, task.id, { nowIso: NOW });
    expect(started).toMatchObject({ task_id: task.id, event_category: 'task', action: 'started', minutes_logged: 0 });

    await expect(snoozeTask(db, task.id, { nowIso: '2026-12-21T08:00:00+08:00' })).rejects.toThrow(RangeError);
    await expect(snoozeTask(db, task.id, { nowIso: NOW, snoozeMinutes: 0 })).rejects.toThrow(RangeError);
    await expect(unsnoozeTask(db, 9999)).rejects.toThrow('Task not found');

    await completeTask(db, task.id, { nowIso: NOW });
    for (const op of [
      () => snoozeTask(db, task.id, { nowIso: NOW }),
      () => completeTask(db, task.id, { nowIso: NOW }),
      () => startTaskAction(db, task.id, { nowIso: NOW }),
    ]) {
      try {
        await op();
        expect.unreachable('Expected closed task action to reject');
      } catch (err) {
        expect((err as Error).message).not.toContain(secretTitle);
      }
    }
  });
});
