import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { rankNowCards } from '../engine/triage';
import { RaquoDatabase } from './database';
import {
  INVALID_DEADLINE_ERROR, PAST_DEADLINE_ERROR, getDefaultPushedDeadline,
  pushTaskDeadline, shiftDeadlineDraftDays, undoDeadlinePush, validatePushedDeadline,
} from './deadlines';
import { createQuickTask, listEligibleOpenTasks } from './tasks';

const dbs: RaquoDatabase[] = [];
function openTestDb(label: string): RaquoDatabase {
  const instance = new RaquoDatabase(`RaquoDeadlinesTest_${label}_${Date.now()}_${Math.random().toString(36).slice(2)}`);
  dbs.push(instance);
  return instance;
}

afterEach(async () => {
  while (dbs.length > 0) {
    const instance = dbs.pop();
    if (instance) { instance.close(); await instance.delete(); }
  }
});

describe('Deadline Pushed DB helpers and urgency recalculation (US-13 T-13.1)', () => {
  it('updates tasks.due_at in UTC and immediately recalculates triage urgency and Now ranking', async () => {
    const db = openTestDb('recalc');
    const nowIso = '2026-12-22T12:00:00.000Z';
    const lab = await createQuickTask(db, { title: 'Lab Report', est_minutes: 30, due_at: '2026-12-22T18:00:00.000Z' }, nowIso);
    const quiz = await createQuickTask(db, { title: 'Quiz Prep', est_minutes: 30, due_at: '2026-12-23T12:00:00.000Z' }, nowIso);

    const before = rankNowCards({ tasks: await listEligibleOpenTasks(db, nowIso), nowIso, energy: 'medium', contextTag: 'any', availableMinutes: 45 });
    expect(before[0]?.task.id).toBe(lab.id);
    const urgencyBefore = before[0]?.score.urgency ?? 0;

    const pushed = await pushTaskDeadline(db, lab.id, { date: '2026-12-28', time: '23:59' }, { timeZone: 'UTC', nowIso });
    expect(pushed.newDueAt).toBe('2026-12-28T23:59:00.000Z');
    expect((await db.tasks.get(lab.id))?.due_at).toBe('2026-12-28T23:59:00.000Z');

    const after = rankNowCards({ tasks: await listEligibleOpenTasks(db, nowIso), nowIso, energy: 'medium', contextTag: 'any', availableMinutes: 45 });
    expect(after[0]?.task.id).toBe(quiz.id);
    const labAfter = after.find((c) => c.task.id === lab.id);
    expect((labAfter?.score.urgency ?? 1)).toBeLessThan(urgencyBefore);
  });

  it('blocks past or present deadlines with exact AC error and leaves existing due_at untouched', async () => {
    const db = openTestDb('past');
    const nowIso = '2026-12-22T12:00:00.000Z';
    const task = await createQuickTask(db, { title: 'Essay Draft', due_at: '2026-12-24T17:00:00.000Z' }, nowIso);

    expect(validatePushedDeadline({ date: '2026-12-22', time: '11:59' }, { timeZone: 'UTC', nowIso })).toEqual({ ok: false, error: PAST_DEADLINE_ERROR });
    expect(validatePushedDeadline({ date: '2026-12-22', time: '12:00' }, { timeZone: 'UTC', nowIso })).toEqual({ ok: false, error: PAST_DEADLINE_ERROR });
    expect(validatePushedDeadline({ date: '2026-13-45', time: '12:00' }, { timeZone: 'UTC', nowIso })).toEqual({ ok: false, error: INVALID_DEADLINE_ERROR });

    await expect(pushTaskDeadline(db, task.id, { date: '2026-12-21', time: '23:59' }, { timeZone: 'UTC', nowIso })).rejects.toThrow(PAST_DEADLINE_ERROR);
    expect((await db.tasks.get(task.id))?.due_at).toBe('2026-12-24T17:00:00.000Z');
  });

  it('restores prior due_at atomically via undoDeadlinePush and rejects non-open or missing tasks', async () => {
    const db = openTestDb('undo');
    const nowIso = '2026-12-22T12:00:00.000Z';
    const task = await createQuickTask(db, { title: 'Problem Set 4', due_at: null }, nowIso);

    const pushed = await pushTaskDeadline(db, task.id, { date: '2026-12-25', time: '18:00' }, { timeZone: 'UTC', nowIso });
    expect(pushed.previousDueAt).toBeNull();
    const restored = await undoDeadlinePush(db, pushed.undo);
    expect(restored.due_at).toBeNull();
    expect((await db.tasks.get(task.id))?.due_at).toBeNull();

    await db.tasks.update(task.id, { status: 'done', completed_at: nowIso });
    await expect(pushTaskDeadline(db, task.id, { date: '2026-12-26', time: '18:00' }, { timeZone: 'UTC', nowIso })).rejects.toThrow('Only open tasks');
    await expect(pushTaskDeadline(db, 999_999, { date: '2026-12-26', time: '18:00' }, { timeZone: 'UTC', nowIso })).rejects.toThrow('Task not found');
  });

  it('prefills defaults, shifts days safely, and converts DST local wall times accurately', () => {
    const nowIso = '2026-03-08T08:00:00.000Z'; // 00:00 PST on US spring-forward day
    expect(getDefaultPushedDeadline({ due_at: null }, nowIso, 'America/Los_Angeles')).toEqual({ date: '2026-03-09', time: '23:59' });
    expect(getDefaultPushedDeadline({ due_at: '2026-03-09T17:00:00.000Z' }, nowIso, 'America/Los_Angeles')).toEqual({ date: '2026-03-10', time: '10:00' });
    expect(shiftDeadlineDraftDays({ date: '2026-03-09', time: '17:00' }, 3, '2026-03-08')).toEqual({ date: '2026-03-12', time: '17:00' });

    const pdtRes = validatePushedDeadline({ date: '2026-03-09', time: '10:00' }, { timeZone: 'America/Los_Angeles', nowIso });
    expect(pdtRes).toEqual({ ok: true, dueAt: '2026-03-09T17:00:00.000Z' });
  });
});
