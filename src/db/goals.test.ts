import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  TIGHT_SPACING_NOTICE, formatGoalContrastLabel, validateGoalDraft,
} from '../engine/goalChunker';
import { rankNowCards } from '../engine/triage';
import { createRaquoDatabase, type RaquoDatabase } from './database';
import { createSpacedGoal, listGoals, removeGoal, updateGoal } from './goals';
import { completeTask } from './taskActions';

const NOW = '2026-12-20T09:00:00.000Z';

describe('Spaced exam and project auto-chunking (US-04 T-04.1)', () => {
  let db: RaquoDatabase;
  beforeEach(() => {
    db = createRaquoDatabase(`raquo-goals-${Math.random().toString(36).slice(2)}`, { indexedDB: new IDBFactory(), IDBKeyRange });
  });
  afterEach(async () => { db.close(); await db.delete(); });

  it('Scenario 1: splits 210m Exam due in 7 days into 6x35m sessions across Dec 20-26 and surfaces Session 1 then Session 2', async () => {
    const res = await createSpacedGoal(db, {
      title: 'Algorithms Midterm', goal_type: 'exam', total_est_minutes: 210, due_date: '2026-12-27',
    }, { timeZone: 'UTC', nowIso: NOW });

    expect(res.spacingNotice).toBeNull();
    expect(res.goal).toMatchObject({ title: 'Algorithms Midterm', goal_type: 'exam', total_est_minutes: 210, total_sessions: 6 });
    expect(res.tasks).toHaveLength(6);
    expect(res.tasks.every((t) => t.est_minutes === 35 && t.parent_goal_id === res.goal.id)).toBe(true);
    expect(res.tasks[0]).toMatchObject({ title: 'Algorithms Midterm - Session 1 of 6', session_index: 1, target_date: '2026-12-20' });
    expect(res.tasks[5]).toMatchObject({ title: 'Algorithms Midterm - Session 6 of 6', session_index: 6, target_date: '2026-12-26' });
    expect(new Set(res.tasks.map((t) => t.target_date)).size).toBe(6);
    expect(formatGoalContrastLabel(35, 210)).toBe('35m of 3h 30m');

    const firstNow = rankNowCards({ tasks: await db.tasks.toArray(), nowIso: NOW, energy: 'medium', contextTag: 'campus', availableMinutes: 45 });
    expect(firstNow).toHaveLength(1);
    expect(firstNow[0]?.task.title).toBe('Algorithms Midterm - Session 1 of 6');

    await completeTask(db, res.tasks[0]!.id, { nowIso: NOW });
    const nextNow = rankNowCards({ tasks: await db.tasks.toArray(), nowIso: NOW, energy: 'medium', contextTag: 'campus', availableMinutes: 45 });
    expect(nextNow).toHaveLength(1);
    expect(nextNow[0]?.task.title).toBe('Algorithms Midterm - Session 2 of 6');
  });

  it('Scenario 2: blocks past due dates with exact inline message and writes zero records', async () => {
    const pastDraft = { title: 'Compiler Project', goal_type: 'project' as const, total_est_minutes: 140, due_date: '2026-12-19' };
    expect(validateGoalDraft(pastDraft, '2026-12-20').due_date).toBe('Due date must be today or later');
    await expect(createSpacedGoal(db, pastDraft, { timeZone: 'UTC', nowIso: NOW })).rejects.toThrow('Due date must be today or later');
    expect(await db.goals.count()).toBe(0);
    expect(await db.tasks.count()).toBe(0);
  });

  it('shows tight-spacing notice with <=2 sessions/day across [today, due-1] and allows same-day deadlines', async () => {
    const tight = await createSpacedGoal(db, {
      title: 'OS Lab', goal_type: 'project', total_est_minutes: 210, due_date: '2026-12-24',
    }, { timeZone: 'UTC', nowIso: NOW });
    expect(tight.spacingNotice).toBe(TIGHT_SPACING_NOTICE);
    expect(tight.tasks).toHaveLength(6);
    const counts = new Map<string, number>();
    for (const t of tight.tasks) {
      expect(t.target_date! >= '2026-12-20' && t.target_date! <= '2026-12-23').toBe(true);
      counts.set(t.target_date!, (counts.get(t.target_date!) ?? 0) + 1);
    }
    expect(Math.max(...counts.values())).toBe(2);

    const sameDay = await createSpacedGoal(db, {
      title: 'Quiz Review', goal_type: 'exam', total_est_minutes: 70, due_date: '2026-12-20',
    }, { timeZone: 'UTC', nowIso: NOW });
    expect(sameDay.spacingNotice).toBe(TIGHT_SPACING_NOTICE);
    expect(sameDay.tasks.map((t) => t.target_date)).toEqual(['2026-12-20', '2026-12-20']);
  });

  it('preserves exact sum on non-35-multiple totals, enforces PII-free guards, and cascade-deletes goals', async () => {
    const res = await createSpacedGoal(db, {
      title: 'Systems Paper', goal_type: 'project', total_est_minutes: 100, due_date: '2026-12-25',
    }, { timeZone: 'UTC', nowIso: NOW });
    expect(res.tasks.map((t) => t.est_minutes)).toEqual([34, 33, 33]);
    expect(await listGoals(db)).toHaveLength(1);

    const secret = 'Confidential Thesis Appeal';
    try {
      await createSpacedGoal(db, { title: secret, goal_type: 'exam', total_est_minutes: 60, due_date: '2026-12-25' }, { timeZone: 'UTC', nowIso: NOW });
      expect.unreachable('Expected <= 60m goal to reject');
    } catch (err) {
      expect((err as Error).message).not.toContain(secret);
    }
    await expect(createSpacedGoal(db, { title: 'Bad TZ', goal_type: 'exam', total_est_minutes: 120, due_date: '2026-12-25' }, { timeZone: 'UTC', nowIso: '2026-12-20T09:00:00+08:00' })).rejects.toThrow(RangeError);

    await removeGoal(db, res.goal.id);
    expect(await db.goals.count()).toBe(0);
    expect(await db.tasks.count()).toBe(0);
  });

  it('updates goal title, type, due date, and tiny step across child sessions while keeping progress', async () => {
    const res = await createSpacedGoal(db, {
      title: 'Algorithms Midterm', goal_type: 'exam', total_est_minutes: 105, due_date: '2026-12-25',
    }, { timeZone: 'UTC', nowIso: NOW });
    await completeTask(db, res.tasks[0]!.id, { nowIso: NOW });

    const updated = await updateGoal(db, res.goal.id, {
      title: 'Algorithms Final Review',
      goal_type: 'project',
      due_date: '2026-12-29',
      course_id: null,
      first_tiny_step: 'Review dynamic programming handout',
    }, { timeZone: 'UTC' });

    expect(updated).toMatchObject({
      id: res.goal.id,
      title: 'Algorithms Final Review',
      goal_type: 'project',
      due_at: '2026-12-29T23:59:00.000Z',
    });

    const children = (await db.tasks.where('parent_goal_id').equals(res.goal.id).toArray())
      .sort((a, b) => (a.session_index ?? 0) - (b.session_index ?? 0));
    expect(children[0]).toMatchObject({
      status: 'done',
      title: 'Algorithms Final Review - Session 1 of 3',
      first_tiny_step: 'Review dynamic programming handout',
      due_at: '2026-12-29T23:59:00.000Z',
    });
    expect(children[1]).toMatchObject({
      status: 'open',
      title: 'Algorithms Final Review - Session 2 of 3',
    });
  });
});
