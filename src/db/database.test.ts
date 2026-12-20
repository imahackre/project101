import Dexie from 'dexie';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createPulsePlanDatabase, ensureUserSettings, type PulsePlanDatabase } from './database';
import { TABLE_NAMES, type Task } from './types';

const NOW = '2026-12-21T01:00:00.000Z';

function makeTask(overrides: Partial<Omit<Task, 'id'>> = {}): Omit<Task, 'id'> {
  return {
    parent_goal_id: null, session_index: null, course_id: null, domain: 'study',
    title: 'Sample task', first_tiny_step: null, due_at: null, target_date: null,
    est_minutes: 45, remaining_minutes: 45, actual_minutes: 0, energy_level: 'medium',
    context_tag: 'any', priority_weight: 'medium', is_heavy: 0, status: 'open',
    snoozed_until: null, created_at: NOW, completed_at: null, ...overrides,
  };
}

describe('PulsePlanDatabase v1 schema', () => {
  let testDb: PulsePlanDatabase;

  beforeEach(async () => {
    testDb = createPulsePlanDatabase(`pulseplan-test-${Math.random().toString(36).slice(2)}`, {
      indexedDB: new IDBFactory(),
      IDBKeyRange,
    });
    await testDb.open();
  });

  afterEach(() => {
    testDb.close();
  });

  it('initializes all 9 blueprint tables and 4 compound indexes', () => {
    expect(testDb.tables.map((t) => t.name).sort()).toEqual([...TABLE_NAMES].sort());
    expect(testDb.tasks.schema.idxByName['[status+snoozed_until+due_at]']).toBeDefined();
    expect(testDb.tasks.schema.idxByName['[parent_goal_id+session_index]']).toBeDefined();
    expect(testDb.block_exceptions.schema.idxByName['[exception_date+fixed_block_id]']).toBeDefined();
    expect(testDb.task_events.schema.idxByName['[task_id+created_at]']).toBeDefined();
  });

  it('seeds singleton user_settings defaults idempotently without overwriting edits', async () => {
    const seeded = await ensureUserSettings(testDb, NOW);
    expect(seeded).toEqual({
      id: 1, target_bedtime: '23:30', anchor_wake_earliest: '07:00',
      anchor_wake_latest: '07:45', default_commute_mins: 25, onboarding_completed: 0, updated_at: NOW,
    });
    await testDb.user_settings.update(1, { target_bedtime: '22:45', onboarding_completed: 1 });
    const reread = await ensureUserSettings(testDb, '2026-12-22T00:00:00.000Z');
    expect(reread.target_bedtime).toBe('22:45');
    expect(reread.onboarding_completed).toBe(1);
    expect(await testDb.user_settings.count()).toBe(1);
  });

  it('enforces uniqueness on courses.code, block_exceptions date pair, and nightly_reflections date', async () => {
    await testDb.courses.add({ code: 'CS201', name: 'Data Structures', color_hex: '#3186ff', ema_time_multiplier: 1.0, created_at: NOW });
    await expect(testDb.courses.add({ code: 'CS201', name: 'Dup', color_hex: '#000000', ema_time_multiplier: 1.0, created_at: NOW }))
      .rejects.toMatchObject({ name: 'ConstraintError' });

    await testDb.block_exceptions.add({ fixed_block_id: 1, exception_date: '2026-12-21', action: 'canceled', new_start_time: null, new_end_time: null, created_at: NOW });
    await expect(testDb.block_exceptions.add({ fixed_block_id: 1, exception_date: '2026-12-21', action: 'rescheduled', new_start_time: '11:00', new_end_time: '12:00', created_at: NOW }))
      .rejects.toMatchObject({ name: 'ConstraintError' });

    await testDb.nightly_reflections.add({ reflection_date: '2026-12-21', blocker_reason: 'on_track', tasks_completed: 3, focus_minutes: 95, created_at: NOW });
    await expect(testDb.nightly_reflections.add({ reflection_date: '2026-12-21', blocker_reason: 'low_energy', tasks_completed: 1, focus_minutes: 20, created_at: NOW }))
      .rejects.toMatchObject({ name: 'ConstraintError' });
  });

  it('queries compound indexes and retrieves open tasks with null snoozed_until/due_at via status', async () => {
    const goalId = await testDb.goals.add({
      course_id: null, title: 'Algorithms Midterm', goal_type: 'exam',
      due_at: '2026-12-26T09:00:00.000Z', total_est_minutes: 90, total_sessions: 2, created_at: NOW,
    });
    const t2 = await testDb.tasks.add(makeTask({
      parent_goal_id: goalId, session_index: 2, title: 'Chunk 2', first_tiny_step: 'Open notes',
      due_at: '2026-12-26T09:00:00.000Z', target_date: '2026-12-23', energy_level: 'high',
      context_tag: 'laptop', priority_weight: 'high', snoozed_until: '2026-12-21T02:00:00.000Z',
    }));
    await testDb.tasks.add(makeTask({ parent_goal_id: goalId, session_index: 1, title: 'Chunk 1' }));

    const chunks = await testDb.tasks
      .where('[parent_goal_id+session_index]').between([goalId, Dexie.minKey], [goalId, Dexie.maxKey]).toArray();
    expect(chunks.map((c) => c.session_index)).toEqual([1, 2]);

    expect(await testDb.tasks.where('status').equals('open').toArray()).toHaveLength(2);
    const nonNullIndexed = await testDb.tasks
      .where('[status+snoozed_until+due_at]').between(['open', '', ''], ['open', '\uffff', '\uffff']).toArray();
    expect(nonNullIndexed.map((t) => t.id)).toEqual([t2]);

    await testDb.block_exceptions.add({ fixed_block_id: 4, exception_date: '2026-12-22', action: 'canceled', new_start_time: null, new_end_time: null, created_at: NOW });
    const ex = await testDb.block_exceptions.where('[exception_date+fixed_block_id]').equals(['2026-12-22', 4]).toArray();
    expect(ex[0]?.action).toBe('canceled');

    await testDb.task_events.bulkAdd([
      { session_id: null, task_id: t2, event_category: 'task', action: 'partial', minutes_logged: 20, created_at: '2026-12-21T01:25:00.000Z' },
      { session_id: null, task_id: t2, event_category: 'task', action: 'started', minutes_logged: 0, created_at: '2026-12-21T01:05:00.000Z' },
    ]);
    const events = await testDb.task_events.where('[task_id+created_at]').between([t2, ''], [t2, '\uffff']).toArray();
    expect(events.map((e) => e.action)).toEqual(['started', 'partial']);
  });
});
