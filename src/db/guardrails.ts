import { DEFAULT_RECOVERY_BREAK_MINUTES } from '../engine/guardrails';
import { isUtcIso, localDateOf, nowUtcIso, type UtcIso } from '../engine/time';
import type { RaquoDatabase } from './database';
import type { TaskEvent } from './types';

export interface StartWithOverrideOptions { sessionId?: number | null; nowIso?: UtcIso; guardrailActive?: boolean }
export interface StartWithOverrideResult { startedEvent: TaskEvent; overrideEvent: TaskEvent | null }

export async function listTodayTaskEvents(db: RaquoDatabase, nowIso: UtcIso, timeZone: string): Promise<TaskEvent[]> {
  if (!isUtcIso(nowIso)) throw new RangeError('Expected valid UTC ISO-8601 timestamp');
  const todayDate = localDateOf(nowIso, timeZone);
  return (await db.task_events.toArray())
    .filter((ev) => isUtcIso(ev.created_at) && localDateOf(ev.created_at, timeZone) === todayDate)
    .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id - b.id);
}

export async function logRecoveryBreak(
  db: RaquoDatabase,
  options: { minutes?: number; sessionId?: number | null; nowIso?: UtcIso } = {},
): Promise<TaskEvent> {
  const nowIso = options.nowIso ?? nowUtcIso();
  if (!isUtcIso(nowIso)) throw new RangeError('Expected valid UTC ISO-8601 timestamp');
  const minutes = options.minutes ?? DEFAULT_RECOVERY_BREAK_MINUTES;
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 120) {
    throw new RangeError('Break duration must be between 1 and 120 minutes');
  }
  const payload: Omit<TaskEvent, 'id'> = {
    session_id: options.sessionId ?? null, task_id: null, event_category: 'break',
    action: 'completed', minutes_logged: minutes, created_at: nowIso,
  };
  return { id: await db.task_events.add(payload), ...payload };
}

/** Starts an open task without blocking; records an `override` event when bypassing an active guardrail on high-focus study. */
export async function startTaskWithOverride(
  db: RaquoDatabase,
  taskId: number,
  options: StartWithOverrideOptions = {},
): Promise<StartWithOverrideResult> {
  const nowIso = options.nowIso ?? nowUtcIso();
  if (!isUtcIso(nowIso)) throw new RangeError('Expected valid UTC ISO-8601 timestamp');
  return db.transaction('rw', [db.tasks, db.task_events], async () => {
    const task = await db.tasks.get(taskId);
    if (!task) throw new Error('Task not found');
    if (task.status !== 'open') throw new Error('Only open tasks can be started');

    let overrideEvent: TaskEvent | null = null;
    if (options.guardrailActive && task.domain === 'study' && task.energy_level === 'high') {
      const ov: Omit<TaskEvent, 'id'> = {
        session_id: options.sessionId ?? null, task_id: taskId, event_category: 'task',
        action: 'override', minutes_logged: 0, created_at: nowIso,
      };
      overrideEvent = { id: await db.task_events.add(ov), ...ov };
    }
    const st: Omit<TaskEvent, 'id'> = {
      session_id: options.sessionId ?? null, task_id: taskId, event_category: 'task',
      action: 'started', minutes_logged: 0, created_at: nowIso,
    };
    const startedEvent: TaskEvent = { id: await db.task_events.add(st), ...st };
    return { startedEvent, overrideEvent };
  });
}
