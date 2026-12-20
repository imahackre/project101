import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRaquoDatabase, ensureUserSettings, RaquoDatabase, V1_STORES } from './database';
import {
  deleteCourse, deleteFixedBlock, deleteGoal, deleteTask,
  deleteTriageSession, upsertBlockException, upsertNightlyReflection,
} from './integrity';
import { openWithMigrationRecovery } from './recovery';
import type { Task } from './types';

const NOW = '2026-12-21T03:00:00.000Z';

function makeTask(overrides: Partial<Omit<Task, 'id'>> = {}): Omit<Task, 'id'> {
  return {
    parent_goal_id: null, session_index: null, course_id: null, domain: 'study',
    title: 'Sample task', first_tiny_step: null, due_at: null, target_date: null,
    est_minutes: 30, remaining_minutes: 30, actual_minutes: 0, energy_level: 'medium',
    context_tag: 'any', priority_weight: 'medium', is_heavy: 0, status: 'open',
    snoozed_until: null, created_at: NOW, completed_at: null, ...overrides,
  };
}

class FailingV2Database extends RaquoDatabase {
  constructor(name: string, opts: { indexedDB: IDBFactory; IDBKeyRange: typeof IDBKeyRange }) {
    super(name, opts);
    this.version(2).stores(V1_STORES).upgrade(async (tx) => {
      await tx.table('tasks').clear();
      throw new Error('Simulated v1-to-v2 failure on Therapy intake form');
    });
  }
}

describe('referential integrity and migration recovery', () => {
  let idb: IDBFactory;
  let dbName: string;
  let testDb: RaquoDatabase;

  beforeEach(async () => {
    idb = new IDBFactory();
    dbName = `raquo-int-${Math.random().toString(36).slice(2)}`;
    testDb = createRaquoDatabase(dbName, { indexedDB: idb, IDBKeyRange });
    await testDb.open();
  });

  afterEach(() => { testDb.close(); });

  it('nulls course_id on fixed_blocks, goals, and tasks when deleting a course', async () => {
    const cid = await testDb.courses.add({ code: 'CS201', name: 'Algorithms', color_hex: '#3186ff', ema_time_multiplier: 1.0, created_at: NOW });
    const bid = await testDb.fixed_blocks.add({ course_id: cid, title: 'CS201 Lec', block_type: 'class', day_of_week: 0, start_time: '10:00', end_time: '11:30', location_tag: 'campus', is_active: 1 });
    const gid = await testDb.goals.add({ course_id: cid, title: 'Midterm', goal_type: 'exam', due_at: NOW, total_est_minutes: 90, total_sessions: 2, created_at: NOW });
    const tid = await testDb.tasks.add(makeTask({ course_id: cid, title: 'Read ch 4' }));

    await deleteCourse(testDb, cid);
    expect(await testDb.courses.get(cid)).toBeUndefined();
    expect((await testDb.fixed_blocks.get(bid))?.course_id).toBeNull();
    expect((await testDb.goals.get(gid))?.course_id).toBeNull();
    expect((await testDb.tasks.get(tid))?.course_id).toBeNull();
  });

  it('cascades deletes for fixed_blocks, goals -> tasks -> task_events, tasks, and nulls session_id', async () => {
    const bid = await testDb.fixed_blocks.add({ course_id: null, title: 'Gym', block_type: 'workout', day_of_week: 1, start_time: '17:00', end_time: '18:00', location_tag: 'campus', is_active: 1 });
    await testDb.block_exceptions.add({ fixed_block_id: bid, exception_date: '2026-12-22', action: 'canceled', new_start_time: null, new_end_time: null, created_at: NOW });
    await deleteFixedBlock(testDb, bid);
    expect(await testDb.block_exceptions.count()).toBe(0);

    const gid = await testDb.goals.add({ course_id: null, title: 'Final Paper', goal_type: 'project', due_at: NOW, total_est_minutes: 60, total_sessions: 2, created_at: NOW });
    const goalTask = await testDb.tasks.add(makeTask({ parent_goal_id: gid, session_index: 1 }));
    const soloTask = await testDb.tasks.add(makeTask({ title: 'Buy notebook' }));
    const sid = await testDb.triage_sessions.add({ energy_level: 'medium', available_minutes: 30, context_tag: 'campus', created_at: NOW });
    await testDb.task_events.add({ session_id: sid, task_id: goalTask, event_category: 'task', action: 'started', minutes_logged: 0, created_at: NOW });
    const soloEvent = await testDb.task_events.add({ session_id: sid, task_id: soloTask, event_category: 'task', action: 'partial', minutes_logged: 15, created_at: NOW });

    await deleteGoal(testDb, gid);
    expect(await testDb.tasks.get(goalTask)).toBeUndefined();
    expect(await testDb.task_events.where('task_id').equals(goalTask).count()).toBe(0);
    expect(await testDb.tasks.get(soloTask)).toBeDefined();
    await deleteTriageSession(testDb, sid);
    expect((await testDb.task_events.get(soloEvent))?.session_id).toBeNull();
    await deleteTask(testDb, soloTask);
    expect(await testDb.task_events.get(soloEvent)).toBeUndefined();
  });

  it('upserts block_exceptions and nightly_reflections in place without ConstraintError', async () => {
    const bid = await testDb.fixed_blocks.add({ course_id: null, title: 'CS215', block_type: 'class', day_of_week: 2, start_time: '10:00', end_time: '11:30', location_tag: 'campus', is_active: 1 });
    await expect(upsertBlockException(testDb, { fixed_block_id: 999, exception_date: '2026-12-23', action: 'canceled', new_start_time: null, new_end_time: null })).rejects.toThrow('Fixed block not found');
    const first = await upsertBlockException(testDb, { fixed_block_id: bid, exception_date: '2026-12-23', action: 'rescheduled', new_start_time: '10:30', new_end_time: '12:00', created_at: NOW });
    const second = await upsertBlockException(testDb, { fixed_block_id: bid, exception_date: '2026-12-23', action: 'canceled', new_start_time: null, new_end_time: null, created_at: NOW });
    expect(first.previous).toBeNull();
    expect(second.record.id).toBe(first.record.id);
    expect(second.previous?.action).toBe('rescheduled');
    expect(await testDb.block_exceptions.count()).toBe(1);

    const r1 = await upsertNightlyReflection(testDb, { reflection_date: '2026-12-21', blocker_reason: 'low_energy', tasks_completed: 2, focus_minutes: 40, created_at: NOW });
    const r2 = await upsertNightlyReflection(testDb, { reflection_date: '2026-12-21', blocker_reason: 'on_track', tasks_completed: 3, focus_minutes: 75, created_at: NOW });
    expect(r2.id).toBe(r1.id);
    expect(r2.tasks_completed).toBe(3);
    expect(await testDb.nightly_reflections.count()).toBe(1);
  });

  it('preserves v1 data and builds a PII-safe JSON recovery snapshot if v2 upgrade throws (NFR-08)', async () => {
    await ensureUserSettings(testDb, NOW);
    await testDb.tasks.add(makeTask({ title: 'Therapy intake form' }));
    testDb.close();
    const opts = { indexedDB: idb, IDBKeyRange };
    const healthy = await openWithMigrationRecovery(createRaquoDatabase(dbName, opts), opts, NOW);
    expect(healthy.ok).toBe(true);
    if (healthy.ok) healthy.database.close();

    const result = await openWithMigrationRecovery(new FailingV2Database(dbName, opts), opts, NOW);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errorName).not.toContain('Therapy intake form');
      expect(result.suggestedFilename).toBe('raquo-recovery-2026-12-21.json');
      expect(result.recoverySnapshot?.schemaVersion).toBe(1);
      expect(result.recoverySnapshot?.tables['tasks']).toHaveLength(1);
      expect(result.recoveryJson).toContain('Therapy intake form');
    }
    const verifyV1 = createRaquoDatabase(dbName, opts);
    await verifyV1.open();
    expect((await verifyV1.tasks.toArray())[0]?.title).toBe('Therapy intake form');
    verifyV1.close();
  });
});
