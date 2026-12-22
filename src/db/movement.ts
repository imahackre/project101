import { isUtcIso, nowUtcIso, type UtcIso } from '../engine/time';
import type { RaquoDatabase } from './database';
import type { TaskEvent } from './types';

export interface MovementUndoToken {
  kind: 'movement_event';
  eventId: number;
}

export interface MovementActionResult {
  event: TaskEvent;
  undo: MovementUndoToken;
}

/** Logs a completed movement reset (`event_category='movement'`, `action='completed'`) in `task_events` (`US-09`). */
export async function completeMovementReset(
  db: RaquoDatabase,
  options: { minutes: number; sessionId?: number | null; nowIso?: UtcIso },
): Promise<MovementActionResult> {
  const nowIso = options.nowIso ?? nowUtcIso();
  if (!isUtcIso(nowIso)) throw new RangeError('Expected valid UTC ISO-8601 timestamp');
  if (!Number.isInteger(options.minutes) || options.minutes < 1 || options.minutes > 180) {
    throw new RangeError('Movement duration must be between 1 and 180 minutes');
  }
  const payload: Omit<TaskEvent, 'id'> = {
    session_id: options.sessionId ?? null,
    task_id: null,
    event_category: 'movement',
    action: 'completed',
    minutes_logged: options.minutes,
    created_at: nowIso,
  };
  const eventId = await db.task_events.add(payload);
  return { event: { id: eventId, ...payload }, undo: { kind: 'movement_event', eventId } };
}

/** Hides movement cards for the rest of today without affecting study or errand tasks (`US-09` Not today). */
export async function dismissMovementResetForToday(
  db: RaquoDatabase,
  options: { sessionId?: number | null; nowIso?: UtcIso } = {},
): Promise<MovementActionResult> {
  const nowIso = options.nowIso ?? nowUtcIso();
  if (!isUtcIso(nowIso)) throw new RangeError('Expected valid UTC ISO-8601 timestamp');
  const payload: Omit<TaskEvent, 'id'> = {
    session_id: options.sessionId ?? null,
    task_id: null,
    event_category: 'movement',
    action: 'snoozed',
    minutes_logged: 0,
    created_at: nowIso,
  };
  const eventId = await db.task_events.add(payload);
  return { event: { id: eventId, ...payload }, undo: { kind: 'movement_event', eventId } };
}

/** Rolls back a completed or dismissed movement event when the student taps Undo. */
export async function undoMovementEvent(db: RaquoDatabase, token: MovementUndoToken): Promise<void> {
  await db.task_events.delete(token.eventId);
}
