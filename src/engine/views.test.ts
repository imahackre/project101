import { describe, expect, it } from 'vitest';
import type { FixedBlock, Goal, Task } from '../db/types';
import {
  BACKLOG_FILTERS, buildBacklogDisplayModel, buildWeeklyScheduleView, getBacklogEmptyCopy,
  isGoalSessionUnlocked, partitionBacklogTasks,
} from './views';

const NOW = '2026-12-22T12:00:00.000Z';

function makeTask(id: number, overrides: Partial<Task> = {}): Task {
  return {
    id, parent_goal_id: null, session_index: null, course_id: null, domain: 'study',
    title: `Task ${id}`, first_tiny_step: null, due_at: null, target_date: null,
    est_minutes: 30, remaining_minutes: 30, actual_minutes: 0, energy_level: 'medium',
    context_tag: 'any', priority_weight: 'medium', is_heavy: 0, status: 'open',
    snoozed_until: null, created_at: '2026-12-22T08:00:00.000Z', completed_at: null,
    ...overrides,
  };
}

function makeBlock(id: number, overrides: Partial<FixedBlock> = {}): FixedBlock {
  return {
    id, course_id: null, title: `Block ${id}`, block_type: 'class', day_of_week: 0,
    start_time: '10:00', end_time: '11:00', location_tag: 'campus', is_active: 1,
    ...overrides,
  };
}

describe('Backlog and Weekly Schedule view helpers (US-14 T-14.1)', () => {
  it('partitions open, active snoozed, expired snoozed, and done tasks while excluding archived items', () => {
    const input = [
      makeTask(1, { due_at: '2026-12-24T12:00:00.000Z' }),
      makeTask(2, { due_at: '2026-12-23T12:00:00.000Z' }),
      makeTask(3, { snoozed_until: '2026-12-22T15:00:00.000Z' }),
      makeTask(4, { snoozed_until: '2026-12-22T13:30:00.000Z' }),
      makeTask(5, { snoozed_until: '2026-12-22T11:59:00.000Z', created_at: '2026-12-22T07:00:00.000Z' }),
      makeTask(6, { status: 'done', completed_at: '2026-12-21T18:00:00.000Z' }),
      makeTask(7, { status: 'done', completed_at: '2026-12-22T09:00:00.000Z' }),
      makeTask(8, { status: 'archived' }),
    ];
    const snapshot = [...input];
    const res = partitionBacklogTasks(input, NOW);

    expect(input).toEqual(snapshot);
    expect(res.open.map((t) => t.id)).toEqual([2, 1, 5]);
    expect(res.snoozed.map((t) => t.id)).toEqual([4, 3]);
    expect(res.done.map((t) => t.id)).toEqual([7, 6]);
    expect(res.counts).toEqual({ open: 3, snoozed: 2, done: 2 });
    expect(res.total).toBe(7);
    expect(() => partitionBacklogTasks([], '2026-12-22')).toThrow(RangeError);
  });

  it('provides calm, guilt-free empty messages and a + Quick Capture CTA for every filter tab', () => {
    for (const filter of BACKLOG_FILTERS) {
      const copy = getBacklogEmptyCopy(filter);
      expect(copy.heading.length).toBeGreaterThan(0);
      expect(copy.message.length).toBeGreaterThan(0);
      expect(copy.ctaLabel).toContain('+');
      expect(`${copy.heading} ${copy.message}`).not.toMatch(/overdue|streak|failed|behind/i);
    }
  });

  it('groups active weekly blocks Mon-Sun sorted by start_time and supports showing paused blocks', () => {
    const blocks = [
      makeBlock(1, { day_of_week: 4, start_time: '14:00', end_time: '15:30', title: 'Fri Lab' }),
      makeBlock(2, { day_of_week: 0, start_time: '13:00', end_time: '14:00', title: 'Mon Afternoon' }),
      makeBlock(3, { day_of_week: 0, start_time: '08:30', end_time: '10:00', title: 'Mon Morning' }),
      makeBlock(4, { day_of_week: 2, start_time: '11:00', end_time: '12:00', title: 'Paused Org', is_active: 0 }),
      makeBlock(5, { day_of_week: 6, start_time: '09:00', end_time: '10:00', title: 'Sun Gym', block_type: 'workout' }),
    ];

    const activeView = buildWeeklyScheduleView(blocks);
    expect(activeView.activeCount).toBe(4);
    expect(activeView.pausedCount).toBe(1);
    expect(activeView.totalCount).toBe(5);
    expect(activeView.groups.map((g) => g.label)).toEqual(['Mon', 'Fri', 'Sun']);
    expect(activeView.groups[0]?.blocks.map((b) => b.id)).toEqual([3, 2]);

    const allView = buildWeeklyScheduleView(blocks, 'all');
    expect(allView.groups.map((g) => g.label)).toEqual(['Mon', 'Wed', 'Fri', 'Sun']);
    expect(allView.groups[1]?.blocks.map((b) => b.id)).toEqual([4]);

    expect(buildWeeklyScheduleView([])).toEqual({ groups: [], activeCount: 0, pausedCount: 0, totalCount: 0 });
  });

  it('collapses split goal sessions under one main task and enforces sequential unlock order', () => {
    const goal: Goal = {
      id: 10, course_id: 1, title: 'Algorithms Midterm', goal_type: 'exam',
      due_at: '2026-12-29T23:59:00.000Z', total_est_minutes: 105, total_sessions: 3,
      created_at: '2026-12-22T08:00:00.000Z',
    };
    const standalone = makeTask(1, { title: 'Read Ch 4' });
    const s1 = makeTask(2, { parent_goal_id: 10, session_index: 1, title: 'Algorithms Midterm - Session 1 of 3', est_minutes: 35, remaining_minutes: 35 });
    const s2 = makeTask(3, { parent_goal_id: 10, session_index: 2, title: 'Algorithms Midterm - Session 2 of 3', est_minutes: 35, remaining_minutes: 35 });
    const s3 = makeTask(4, { parent_goal_id: 10, session_index: 3, title: 'Algorithms Midterm - Session 3 of 3', est_minutes: 35, remaining_minutes: 35 });

    const initial = buildBacklogDisplayModel([standalone, s3, s1, s2], [goal], NOW);
    expect(initial.counts).toEqual({ open: 2, snoozed: 0, done: 0 });
    expect(initial.total).toBe(2);
    const goalEntry = initial.open.find((e) => e.kind === 'goal');
    expect(goalEntry?.kind).toBe('goal');
    if (goalEntry?.kind === 'goal') {
      expect(goalEntry.title).toBe('Algorithms Midterm');
      expect(goalEntry.doneCount).toBe(0);
      expect(goalEntry.nextAvailableSession?.id).toBe(s1.id);
      expect(goalEntry.sessions.map((s) => [s.sessionNumber, s.state, s.lockedBySessionNumber])).toEqual([
        [1, 'available', null],
        [2, 'locked', 1],
        [3, 'locked', 1],
      ]);
    }
    expect(isGoalSessionUnlocked(s1, [standalone, s1, s2, s3])).toBe(true);
    expect(isGoalSessionUnlocked(s2, [standalone, s1, s2, s3])).toBe(false);

    // Completing Session 1 unlocks Session 2 while Session 3 stays locked behind Session 2
    const s1Done = { ...s1, status: 'done' as const, completed_at: '2026-12-22T11:00:00.000Z', remaining_minutes: 0 };
    const afterOne = buildBacklogDisplayModel([standalone, s1Done, s2, s3], [goal], NOW);
    const goalAfterOne = afterOne.open.find((e) => e.kind === 'goal');
    if (goalAfterOne?.kind === 'goal') {
      expect(goalAfterOne.doneCount).toBe(1);
      expect(goalAfterOne.remainingMinutes).toBe(70);
      expect(goalAfterOne.sessions.map((s) => [s.sessionNumber, s.state, s.lockedBySessionNumber])).toEqual([
        [1, 'done', null],
        [2, 'available', null],
        [3, 'locked', 2],
      ]);
    }
    expect(isGoalSessionUnlocked(s2, [standalone, s1Done, s2, s3])).toBe(true);
    expect(isGoalSessionUnlocked(s3, [standalone, s1Done, s2, s3])).toBe(false);

    // Snoozing the active session moves the goal to Snoozed and keeps later sessions locked
    const s2Snoozed = { ...s2, snoozed_until: '2026-12-22T14:00:00.000Z' };
    const whileSnoozed = buildBacklogDisplayModel([standalone, s1Done, s2Snoozed, s3], [goal], NOW);
    expect(whileSnoozed.counts).toEqual({ open: 1, snoozed: 1, done: 0 });
    const snoozedGoal = whileSnoozed.snoozed[0];
    expect(snoozedGoal?.kind).toBe('goal');
    if (snoozedGoal?.kind === 'goal') {
      expect(snoozedGoal.sessions.map((s) => s.state)).toEqual(['done', 'snoozed', 'locked']);
    }

    // Completing all sessions moves the goal to Done
    const s2Done = { ...s2, status: 'done' as const, completed_at: '2026-12-22T11:30:00.000Z', remaining_minutes: 0 };
    const s3Done = { ...s3, status: 'done' as const, completed_at: '2026-12-22T12:00:00.000Z', remaining_minutes: 0 };
    const allDone = buildBacklogDisplayModel([standalone, s1Done, s2Done, s3Done], [goal], NOW);
    expect(allDone.counts).toEqual({ open: 1, snoozed: 0, done: 1 });
    expect(allDone.done[0]?.kind).toBe('goal');
  });
});
