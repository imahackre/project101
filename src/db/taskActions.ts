import type { RaquoDatabase } from './database';
import type { Task, TaskEvent } from './types';
import { isUtcIso, nowUtcIso, type UtcIso } from '../engine/time';

export const SNOOZE_DURATION_MINUTES = 120;
export const UNDO_WINDOW_MS = 5_000;

export interface TaskActionOptions {
  sessionId?: number | null;
  nowIso?: UtcIso;
  snoozeMinutes?: number;
}

export interface TaskActionUndoToken {
  kind: 'snoozed' | 'completed';
  taskId: number;
  eventId: number;
  previousStatus: Task['status'];
  previousCompletedAt: string | null;
  previousSnoozedUntil: string | null;
}

export interface TaskActionResult {
  task: Task;
  event: TaskEvent;
  undo: TaskActionUndoToken;
}

function resolveNowIso(nowIso?: UtcIso): UtcIso {
  const value = nowIso ?? nowUtcIso();
  if (!isUtcIso(value)) throw new RangeError('Expected valid UTC ISO-8601 timestamp');
  return value;
}

/** Transactionally snoozes an open task for 2 hours (default), logs a `snoozed` event, and returns an undo token. */
export async function snoozeTask(
  db: RaquoDatabase,
  taskId: number,
  options: TaskActionOptions = {},
): Promise<TaskActionResult> {
  const nowIso = resolveNowIso(options.nowIso);
  const snoozeMinutes = options.snoozeMinutes ?? SNOOZE_DURATION_MINUTES;
  if (!Number.isInteger(snoozeMinutes) || snoozeMinutes < 1 || snoozeMinutes > 1440) {
    throw new RangeError('Snooze duration must be between 1 and 1440 minutes');
  }
  const snoozedUntil = new Date(Date.parse(nowIso) + snoozeMinutes * 60_000).toISOString();

  return db.transaction('rw', [db.tasks, db.task_events], async () => {
    const task = await db.tasks.get(taskId);
    if (!task) throw new Error('Task not found');
    if (task.status !== 'open') throw new Error('Only open tasks can be snoozed');

    await db.tasks.update(taskId, { snoozed_until: snoozedUntil });
    const eventPayload: Omit<TaskEvent, 'id'> = {
      session_id: options.sessionId ?? null,
      task_id: taskId,
      event_category: 'task',
      action: 'snoozed',
      minutes_logged: 0,
      created_at: nowIso,
    };
    const eventId = await db.task_events.add(eventPayload);
    return {
      task: { ...task, snoozed_until: snoozedUntil },
      event: { id: eventId, ...eventPayload },
      undo: {
        kind: 'snoozed',
        taskId,
        eventId,
        previousStatus: task.status,
        previousCompletedAt: task.completed_at,
        previousSnoozedUntil: task.snoozed_until,
      },
    };
  });
}

/** Transactionally marks an open task done, logs a `completed` event, and returns an undo token. */
export async function completeTask(
  db: RaquoDatabase,
  taskId: number,
  options: TaskActionOptions = {},
): Promise<TaskActionResult> {
  const nowIso = resolveNowIso(options.nowIso);

  return db.transaction('rw', [db.tasks, db.task_events], async () => {
    const task = await db.tasks.get(taskId);
    if (!task) throw new Error('Task not found');
    if (task.status !== 'open') throw new Error('Only open tasks can be completed');

    await db.tasks.update(taskId, { status: 'done', completed_at: nowIso, snoozed_until: null });
    const eventPayload: Omit<TaskEvent, 'id'> = {
      session_id: options.sessionId ?? null,
      task_id: taskId,
      event_category: 'task',
      action: 'completed',
      minutes_logged: 0,
      created_at: nowIso,
    };
    const eventId = await db.task_events.add(eventPayload);
    return {
      task: { ...task, status: 'done', completed_at: nowIso, snoozed_until: null },
      event: { id: eventId, ...eventPayload },
      undo: {
        kind: 'completed',
        taskId,
        eventId,
        previousStatus: task.status,
        previousCompletedAt: task.completed_at,
        previousSnoozedUntil: task.snoozed_until,
      },
    };
  });
}

/** Atomically rolls back a `snoozeTask` or `completeTask` action and removes its logged event. */
export async function undoTaskAction(db: RaquoDatabase, token: TaskActionUndoToken): Promise<Task> {
  return db.transaction('rw', [db.tasks, db.task_events], async () => {
    const task = await db.tasks.get(token.taskId);
    if (!task) throw new Error('Task not found');
    const restored = {
      status: token.previousStatus,
      completed_at: token.previousCompletedAt,
      snoozed_until: token.previousSnoozedUntil,
    };
    await db.tasks.update(token.taskId, restored);
    await db.task_events.delete(token.eventId);
    return { ...task, ...restored };
  });
}

/** Records a `started` task_events entry for an open task. */
export async function startTaskAction(
  db: RaquoDatabase,
  taskId: number,
  options: TaskActionOptions = {},
): Promise<TaskEvent> {
  const nowIso = resolveNowIso(options.nowIso);

  return db.transaction('rw', [db.tasks, db.task_events], async () => {
    const task = await db.tasks.get(taskId);
    if (!task) throw new Error('Task not found');
    if (task.status !== 'open') throw new Error('Only open tasks can be started');

    const payload: Omit<TaskEvent, 'id'> = {
      session_id: options.sessionId ?? null,
      task_id: taskId,
      event_category: 'task',
      action: 'started',
      minutes_logged: 0,
      created_at: nowIso,
    };
    const id = await db.task_events.add(payload);
    return { id, ...payload };
  });
}

/** Lists currently snoozed open tasks via the `status` index, ordered by earliest wake time. */
export async function listSnoozedOpenTasks(db: RaquoDatabase, nowIso = nowUtcIso()): Promise<Task[]> {
  const validatedNow = resolveNowIso(nowIso);
  const openTasks = await db.tasks.where('status').equals('open').toArray();
  return openTasks
    .filter((t) => t.snoozed_until !== null && t.snoozed_until > validatedNow)
    .sort((a, b) => (a.snoozed_until ?? '').localeCompare(b.snoozed_until ?? '') || a.id - b.id);
}

/** Clears `snoozed_until` on a task so it immediately re-enters the Now triage pool. */
export async function unsnoozeTask(db: RaquoDatabase, taskId: number): Promise<Task> {
  return db.transaction('rw', db.tasks, async () => {
    const task = await db.tasks.get(taskId);
    if (!task) throw new Error('Task not found');
    await db.tasks.update(taskId, { snoozed_until: null });
    return { ...task, snoozed_until: null };
  });
}
