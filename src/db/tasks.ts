import type { RaquoDatabase } from './database';
import { deleteTask } from './integrity';
import type {
  BinaryFlag, ContextTag, EnergyLevel, PriorityWeight, Task, TaskDomain,
} from './types';
import { isLocalDate, isUtcIso, nowUtcIso } from '../engine/time';

export interface QuickCaptureDraft {
  title: string;
  domain?: TaskDomain;
  est_minutes?: number;
  energy_level?: EnergyLevel;
  context_tag?: ContextTag;
  priority_weight?: PriorityWeight;
  course_id?: number | null;
  first_tiny_step?: string | null;
  is_heavy?: BinaryFlag;
  due_at?: string | null;
  target_date?: string | null;
}

export interface TaskValidationErrors {
  title?: string;
  est_minutes?: string;
  first_tiny_step?: string;
  due_at?: string;
  target_date?: string;
}

export const DEFAULT_QUICK_CAPTURE_DRAFT: Required<QuickCaptureDraft> = {
  title: '', domain: 'study', est_minutes: 30, energy_level: 'medium',
  context_tag: 'any', priority_weight: 'medium', course_id: null,
  first_tiny_step: '', is_heavy: 0, due_at: null, target_date: null,
};

export function validateQuickCaptureDraft(draft: QuickCaptureDraft): TaskValidationErrors {
  const errors: TaskValidationErrors = {};
  const title = draft.title.trim();
  const est = draft.est_minutes ?? DEFAULT_QUICK_CAPTURE_DRAFT.est_minutes;
  const tinyStep = (draft.first_tiny_step ?? '').trim();

  if (title.length === 0) errors.title = 'Add a title';
  else if (title.length > 120) errors.title = 'Title must be 120 characters or fewer';
  if (!Number.isInteger(est) || est < 5 || est > 600) {
    errors.est_minutes = 'Duration must be between 5 and 600 minutes';
  }
  if (tinyStep.length > 160) {
    errors.first_tiny_step = 'First 2-Minute Action must be 160 characters or fewer';
  }
  if (draft.due_at !== undefined && draft.due_at !== null && draft.due_at !== '' && !isUtcIso(draft.due_at)) {
    errors.due_at = 'Due timestamp must be UTC ISO-8601';
  }
  if (draft.target_date !== undefined && draft.target_date !== null && draft.target_date !== '' && !isLocalDate(draft.target_date)) {
    errors.target_date = 'Target date must be YYYY-MM-DD';
  }
  return errors;
}

export async function createQuickTask(
  db: RaquoDatabase,
  draft: QuickCaptureDraft,
  nowIso = nowUtcIso(),
): Promise<Task> {
  const firstError = Object.values(validateQuickCaptureDraft(draft))[0];
  if (firstError !== undefined) throw new RangeError(firstError);
  if (!isUtcIso(nowIso)) throw new RangeError('Expected valid UTC ISO-8601 timestamp');

  return db.transaction('rw', [db.courses, db.tasks], async () => {
    const domain = draft.domain ?? DEFAULT_QUICK_CAPTURE_DRAFT.domain;
    const courseId = domain === 'errand' ? null : (draft.course_id ?? null);
    if (courseId !== null && (await db.courses.get(courseId)) === undefined) {
      throw new Error('Course not found');
    }
    const estMinutes = draft.est_minutes ?? DEFAULT_QUICK_CAPTURE_DRAFT.est_minutes;
    const tinyStep = (draft.first_tiny_step ?? '').trim();
    const payload: Omit<Task, 'id'> = {
      parent_goal_id: null,
      session_index: null,
      course_id: courseId,
      domain,
      title: draft.title.trim(),
      first_tiny_step: tinyStep.length > 0 ? tinyStep : null,
      due_at: draft.due_at ? draft.due_at : null,
      target_date: draft.target_date ? draft.target_date : null,
      est_minutes: estMinutes,
      remaining_minutes: estMinutes,
      actual_minutes: 0,
      energy_level: draft.energy_level ?? DEFAULT_QUICK_CAPTURE_DRAFT.energy_level,
      context_tag: draft.context_tag ?? DEFAULT_QUICK_CAPTURE_DRAFT.context_tag,
      priority_weight: draft.priority_weight ?? DEFAULT_QUICK_CAPTURE_DRAFT.priority_weight,
      is_heavy: draft.is_heavy ?? 0,
      status: 'open',
      snoozed_until: null,
      created_at: nowIso,
      completed_at: null,
    };
    const id = await db.tasks.add(payload);
    return { id, ...payload };
  });
}

export async function updateQuickTask(
  db: RaquoDatabase,
  taskId: number,
  draft: QuickCaptureDraft,
): Promise<Task> {
  const firstError = Object.values(validateQuickCaptureDraft(draft))[0];
  if (firstError !== undefined) throw new RangeError(firstError);

  return db.transaction('rw', [db.courses, db.tasks], async () => {
    const existing = await db.tasks.get(taskId);
    if (existing === undefined) throw new Error('Task not found');

    const domain = draft.domain ?? existing.domain;
    const courseId = domain === 'errand' ? null : (draft.course_id !== undefined ? draft.course_id : existing.course_id);
    if (courseId !== null && (await db.courses.get(courseId)) === undefined) {
      throw new Error('Course not found');
    }

    const estMinutes = draft.est_minutes ?? existing.est_minutes;
    const nextRemaining = existing.status === 'done'
      ? existing.remaining_minutes
      : existing.actual_minutes > 0
        ? Math.max(5, estMinutes - existing.actual_minutes)
        : estMinutes;
    const tinyStep = draft.first_tiny_step !== undefined
      ? (draft.first_tiny_step ?? '').trim()
      : (existing.first_tiny_step ?? '');

    const updated: Task = {
      ...existing,
      domain,
      course_id: courseId,
      title: draft.title.trim(),
      first_tiny_step: tinyStep.length > 0 ? tinyStep : null,
      est_minutes: estMinutes,
      remaining_minutes: nextRemaining,
      energy_level: draft.energy_level ?? existing.energy_level,
      context_tag: draft.context_tag ?? existing.context_tag,
      priority_weight: draft.priority_weight ?? existing.priority_weight,
      is_heavy: draft.is_heavy ?? existing.is_heavy,
      due_at: draft.due_at !== undefined ? (draft.due_at || null) : existing.due_at,
      target_date: draft.target_date !== undefined ? (draft.target_date || null) : existing.target_date,
    };
    await db.tasks.put(updated);
    return updated;
  });
}

export async function removeTask(db: RaquoDatabase, taskId: number): Promise<void> {
  await deleteTask(db, taskId);
}

/** Queries open tasks via the `status` index (IndexedDB omits null compound-index keys) and filters active snoozes. */
export async function listEligibleOpenTasks(
  db: RaquoDatabase,
  nowIso = nowUtcIso(),
): Promise<Task[]> {
  if (!isUtcIso(nowIso)) throw new RangeError('Expected valid UTC ISO-8601 timestamp');
  const openTasks = await db.tasks.where('status').equals('open').toArray();
  return openTasks
    .filter((t) => t.snoozed_until === null || t.snoozed_until <= nowIso)
    .sort((a, b) => {
      if (a.due_at !== null && b.due_at !== null) return a.due_at.localeCompare(b.due_at) || a.created_at.localeCompare(b.created_at) || a.id - b.id;
      if (a.due_at !== null) return -1;
      if (b.due_at !== null) return 1;
      return a.created_at.localeCompare(b.created_at) || a.id - b.id;
    });
}
