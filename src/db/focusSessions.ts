import {
  clearActiveFocusSession, computeElapsedFocusMinutes, computeNextEmaMultiplier, loadActiveFocusSession,
  type ActiveFocusSession, type KeyValueStorage,
} from '../engine/focusTimer';
import { isUtcIso, nowUtcIso, type UtcIso } from '../engine/time';
import type { RaquoDatabase } from './database';
import type { Course, Task, TaskEvent } from './types';

export interface FocusProgressInput {
  taskId: number;
  elapsedMinutes: number;
  sessionId?: number | null;
  nowIso?: UtcIso;
}

export interface FocusProgressResult {
  task: Task;
  event: TaskEvent;
  course: Course | null;
}

export interface InterruptedFocusPrompt {
  session: ActiveFocusSession;
  task: Task;
  elapsedMinutes: number;
}

function validateFocusInput(input: FocusProgressInput): UtcIso {
  const nowIso = input.nowIso ?? nowUtcIso();
  if (!isUtcIso(nowIso)) throw new RangeError('Expected valid UTC ISO-8601 timestamp');
  if (!Number.isInteger(input.elapsedMinutes) || input.elapsedMinutes < 0 || input.elapsedMinutes > 1440) {
    throw new RangeError('Elapsed minutes must be between 0 and 1440');
  }
  return nowIso;
}

/** Logs partial focus progress: decrements remaining_minutes (floor 0), adds actual_minutes, writes `partial` event. */
export async function logPartialFocusProgress(db: RaquoDatabase, input: FocusProgressInput): Promise<FocusProgressResult> {
  const nowIso = validateFocusInput(input);
  return db.transaction('rw', [db.tasks, db.task_events], async () => {
    const task = await db.tasks.get(input.taskId);
    if (!task) throw new Error('Task not found');
    if (task.status !== 'open') throw new Error('Only open tasks can log progress');

    const remaining_minutes = Math.max(0, task.remaining_minutes - input.elapsedMinutes);
    const actual_minutes = task.actual_minutes + input.elapsedMinutes;
    await db.tasks.update(task.id, { remaining_minutes, actual_minutes });
    const ev: Omit<TaskEvent, 'id'> = {
      session_id: input.sessionId ?? null, task_id: task.id, event_category: 'task',
      action: 'partial', minutes_logged: input.elapsedMinutes, created_at: nowIso,
    };
    const id = await db.task_events.add(ev);
    return { task: { ...task, remaining_minutes, actual_minutes }, event: { id, ...ev }, course: null };
  });
}

/** Completes a focused task, logs `completed` event with elapsed minutes, and updates per-course EMA multiplier. */
export async function completeFocusSession(db: RaquoDatabase, input: FocusProgressInput): Promise<FocusProgressResult> {
  const nowIso = validateFocusInput(input);
  return db.transaction('rw', [db.tasks, db.task_events, db.courses], async () => {
    const task = await db.tasks.get(input.taskId);
    if (!task) throw new Error('Task not found');
    if (task.status !== 'open') throw new Error('Only open tasks can be completed');

    const actual_minutes = task.actual_minutes + input.elapsedMinutes;
    const patch = { status: 'done' as const, completed_at: nowIso, snoozed_until: null, remaining_minutes: 0, actual_minutes };
    await db.tasks.update(task.id, patch);
    const ev: Omit<TaskEvent, 'id'> = {
      session_id: input.sessionId ?? null, task_id: task.id, event_category: 'task',
      action: 'completed', minutes_logged: input.elapsedMinutes, created_at: nowIso,
    };
    const id = await db.task_events.add(ev);

    let updatedCourse: Course | null = null;
    if (task.course_id !== null && actual_minutes > 0) {
      const course = await db.courses.get(task.course_id);
      if (course) {
        const ema_time_multiplier = computeNextEmaMultiplier(course.ema_time_multiplier, actual_minutes, task.est_minutes);
        await db.courses.update(course.id, { ema_time_multiplier });
        updatedCourse = { ...course, ema_time_multiplier };
      }
    }
    return { task: { ...task, ...patch }, event: { id, ...ev }, course: updatedCourse };
  });
}

/** Detects an unfinished focus session after OS termination and auto-cleans stale/closed sessions. */
export async function detectInterruptedFocusSession(
  db: RaquoDatabase,
  options: { nowIso?: UtcIso; storage?: KeyValueStorage } = {},
): Promise<InterruptedFocusPrompt | null> {
  const nowIso = options.nowIso ?? nowUtcIso();
  if (!isUtcIso(nowIso)) throw new RangeError('Expected valid UTC ISO-8601 timestamp');
  const session = loadActiveFocusSession(options.storage);
  if (!session) return null;
  const task = await db.tasks.get(session.taskId);
  if (!task || task.status !== 'open') { clearActiveFocusSession(options.storage); return null; }
  return { session, task, elapsedMinutes: computeElapsedFocusMinutes(session, nowIso) };
}
