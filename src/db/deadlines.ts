import type { RaquoDatabase } from './database';
import type { Task } from './types';
import {
  addLocalDays, epochMinutesToIso, isLocalDate, isUtcIso,
  localDateTimeToEpochMinutes, nowUtcIso, parseHHMM, toLocalParts,
  type HHMM, type LocalDate, type UtcIso,
} from '../engine/time';

export const PAST_DEADLINE_ERROR = 'New deadline must be in the future';
export const INVALID_DEADLINE_ERROR = 'Pick a valid date and time';

export interface DeadlineDraft {
  date: LocalDate;
  time: HHMM;
}

export type DeadlineValidationResult =
  | { ok: true; dueAt: UtcIso }
  | { ok: false; error: string };

export interface DeadlinePushOptions {
  timeZone: string;
  nowIso?: UtcIso;
}

export interface DeadlinePushUndoToken {
  kind: 'deadline_pushed';
  taskId: number;
  previousDueAt: UtcIso | null;
}

export interface PushTaskDeadlineResult {
  task: Task;
  previousDueAt: UtcIso | null;
  newDueAt: UtcIso;
  undo: DeadlinePushUndoToken;
}

function isValidHHMM(value: string): boolean {
  try { parseHHMM(value); return true; } catch { return false; }
}

/** Validates a local deadline draft and resolves it to a strictly future UTC ISO-8601 timestamp (`US-13`, `NFR-05`). */
export function validatePushedDeadline(
  draft: DeadlineDraft,
  options: DeadlinePushOptions,
): DeadlineValidationResult {
  const nowIso = options.nowIso ?? nowUtcIso();
  if (!isUtcIso(nowIso)) throw new RangeError('Expected valid UTC ISO-8601 timestamp');
  if (!isLocalDate(draft.date) || !isValidHHMM(draft.time)) {
    return { ok: false, error: INVALID_DEADLINE_ERROR };
  }
  const dueAt = epochMinutesToIso(localDateTimeToEpochMinutes(draft.date, draft.time, options.timeZone));
  if (Date.parse(dueAt) <= Date.parse(nowIso)) {
    return { ok: false, error: PAST_DEADLINE_ERROR };
  }
  return { ok: true, dueAt };
}

/** Prefills the Deadline Pushed picker to +1 day from an existing future deadline, or tomorrow 23:59. */
export function getDefaultPushedDeadline(
  task: Pick<Task, 'due_at'>,
  nowIso: UtcIso,
  timeZone: string,
): DeadlineDraft {
  if (!isUtcIso(nowIso)) throw new RangeError('Expected valid UTC ISO-8601 timestamp');
  if (task.due_at !== null && isUtcIso(task.due_at) && Date.parse(task.due_at) > Date.parse(nowIso)) {
    const dueParts = toLocalParts(task.due_at, timeZone);
    return { date: addLocalDays(dueParts.date, 1), time: dueParts.time };
  }
  const nowParts = toLocalParts(nowIso, timeZone);
  return { date: addLocalDays(nowParts.date, 1), time: '23:59' };
}

/** Shifts a deadline draft forward by `days` (`+1`, `+3`, `+7`) using safe local calendar arithmetic. */
export function shiftDeadlineDraftDays(
  draft: DeadlineDraft,
  days: number,
  fallbackDate: LocalDate,
): DeadlineDraft {
  const baseDate = isLocalDate(draft.date) ? draft.date : fallbackDate;
  return {
    date: addLocalDays(baseDate, days),
    time: isValidHHMM(draft.time) ? draft.time : '23:59',
  };
}

/** Atomically updates `tasks.due_at` for an open task after rejecting past/present timestamps (`US-13`). */
export async function pushTaskDeadline(
  db: RaquoDatabase,
  taskId: number,
  draft: DeadlineDraft,
  options: DeadlinePushOptions,
): Promise<PushTaskDeadlineResult> {
  const validated = validatePushedDeadline(draft, options);
  if (!validated.ok) throw new RangeError(validated.error);

  return db.transaction('rw', db.tasks, async () => {
    const task = await db.tasks.get(taskId);
    if (!task) throw new Error('Task not found');
    if (task.status !== 'open') throw new Error('Only open tasks can update deadlines');

    await db.tasks.update(taskId, { due_at: validated.dueAt });
    return {
      task: { ...task, due_at: validated.dueAt },
      previousDueAt: task.due_at,
      newDueAt: validated.dueAt,
      undo: { kind: 'deadline_pushed', taskId, previousDueAt: task.due_at },
    };
  });
}

/** Atomically restores a task's prior `due_at` value when the student taps Undo after pushing a deadline. */
export async function undoDeadlinePush(db: RaquoDatabase, token: DeadlinePushUndoToken): Promise<Task> {
  return db.transaction('rw', db.tasks, async () => {
    const task = await db.tasks.get(token.taskId);
    if (!task) throw new Error('Task not found');
    await db.tasks.update(token.taskId, { due_at: token.previousDueAt });
    return { ...task, due_at: token.previousDueAt };
  });
}
