import { describe, expect, it } from 'vitest';
import type { FixedBlock, Task } from '../db/types';
import {
  BACKLOG_FILTERS, buildWeeklyScheduleView, getBacklogEmptyCopy, partitionBacklogTasks,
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
});
