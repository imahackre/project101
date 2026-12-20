import type { RaquoDatabase } from './database';
import type { BlockException, NightlyReflection } from './types';

export type UpsertBlockExceptionInput = Omit<BlockException, 'id' | 'created_at'> & { created_at?: string };
export interface UpsertBlockExceptionResult { record: BlockException; previous: BlockException | null }
export type UpsertNightlyReflectionInput = Omit<NightlyReflection, 'id' | 'created_at'> & { created_at?: string };

export async function deleteCourse(db: RaquoDatabase, courseId: number): Promise<void> {
  await db.transaction('rw', [db.courses, db.fixed_blocks, db.goals, db.tasks], async () => {
    await db.fixed_blocks.where('course_id').equals(courseId).modify({ course_id: null });
    await db.goals.where('course_id').equals(courseId).modify({ course_id: null });
    await db.tasks.where('course_id').equals(courseId).modify({ course_id: null });
    await db.courses.delete(courseId);
  });
}

export async function deleteFixedBlock(db: RaquoDatabase, fixedBlockId: number): Promise<void> {
  await db.transaction('rw', [db.fixed_blocks, db.block_exceptions], async () => {
    await db.block_exceptions.where('fixed_block_id').equals(fixedBlockId).delete();
    await db.fixed_blocks.delete(fixedBlockId);
  });
}

export async function deleteGoal(db: RaquoDatabase, goalId: number): Promise<void> {
  await db.transaction('rw', [db.goals, db.tasks, db.task_events], async () => {
    const childTaskIds = await db.tasks.where('parent_goal_id').equals(goalId).primaryKeys();
    if (childTaskIds.length > 0) {
      await db.task_events.where('task_id').anyOf(childTaskIds).delete();
      await db.tasks.bulkDelete(childTaskIds);
    }
    await db.goals.delete(goalId);
  });
}

export async function deleteTask(db: RaquoDatabase, taskId: number): Promise<void> {
  await db.transaction('rw', [db.tasks, db.task_events], async () => {
    await db.task_events.where('task_id').equals(taskId).delete();
    await db.tasks.delete(taskId);
  });
}

export async function deleteTriageSession(db: RaquoDatabase, sessionId: number): Promise<void> {
  await db.transaction('rw', [db.triage_sessions, db.task_events], async () => {
    await db.task_events.where('session_id').equals(sessionId).modify({ session_id: null });
    await db.triage_sessions.delete(sessionId);
  });
}

export async function upsertBlockException(
  db: RaquoDatabase,
  input: UpsertBlockExceptionInput,
): Promise<UpsertBlockExceptionResult> {
  return db.transaction('rw', [db.fixed_blocks, db.block_exceptions], async () => {
    if ((await db.fixed_blocks.get(input.fixed_block_id)) === undefined) {
      throw new Error('Fixed block not found');
    }
    const payload = {
      fixed_block_id: input.fixed_block_id,
      exception_date: input.exception_date,
      action: input.action,
      new_start_time: input.new_start_time,
      new_end_time: input.new_end_time,
      created_at: input.created_at ?? new Date().toISOString(),
    };
    const existing = await db.block_exceptions
      .where('[fixed_block_id+exception_date]')
      .equals([input.fixed_block_id, input.exception_date])
      .first();
    if (existing !== undefined) {
      const updated: BlockException = { id: existing.id, ...payload };
      await db.block_exceptions.put(updated);
      return { record: updated, previous: existing };
    }
    const id = await db.block_exceptions.add(payload);
    return { record: { id, ...payload }, previous: null };
  });
}

export async function upsertNightlyReflection(
  db: RaquoDatabase,
  input: UpsertNightlyReflectionInput,
): Promise<NightlyReflection> {
  return db.transaction('rw', db.nightly_reflections, async () => {
    const payload = {
      reflection_date: input.reflection_date,
      blocker_reason: input.blocker_reason,
      tasks_completed: input.tasks_completed,
      focus_minutes: input.focus_minutes,
      created_at: input.created_at ?? new Date().toISOString(),
    };
    const existing = await db.nightly_reflections.where('reflection_date').equals(input.reflection_date).first();
    if (existing !== undefined) {
      const updated: NightlyReflection = { id: existing.id, ...payload };
      await db.nightly_reflections.put(updated);
      return updated;
    }
    const id = await db.nightly_reflections.add(payload);
    return { id, ...payload };
  });
}
