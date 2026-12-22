import {
  planGoalChunks, validateGoalDraft, type GoalDraft,
} from '../engine/goalChunker';
import {
  epochMinutesToIso, isLocalDate, isUtcIso, localDateOf, localDateTimeToEpochMinutes, nowUtcIso,
  type LocalDate, type UtcIso,
} from '../engine/time';
import type { RaquoDatabase } from './database';
import { deleteGoal } from './integrity';
import type { Goal, GoalType, Task } from './types';

export interface CreateSpacedGoalOptions {
  timeZone: string;
  nowIso?: UtcIso;
}

export interface CreateSpacedGoalResult {
  goal: Goal;
  tasks: Task[];
  spacingNotice: string | null;
}

export interface GoalEditDraft {
  title: string;
  goal_type: GoalType;
  due_date: LocalDate;
  course_id?: number | null;
  first_tiny_step?: string | null;
}

export interface GoalEditValidationErrors {
  title?: string;
  due_date?: string;
  first_tiny_step?: string;
}

export function validateGoalEditDraft(draft: GoalEditDraft): GoalEditValidationErrors {
  const errors: GoalEditValidationErrors = {};
  const title = draft.title.trim();
  const tinyStep = (draft.first_tiny_step ?? '').trim();

  if (title.length === 0) errors.title = 'Add a goal title';
  else if (title.length > 100) errors.title = 'Goal title must be 100 characters or fewer';
  if (!isLocalDate(draft.due_date)) errors.due_date = 'Choose a valid due date';
  if (tinyStep.length > 160) errors.first_tiny_step = 'First 2-Minute Action must be 160 characters or fewer';
  return errors;
}

export async function listGoals(db: RaquoDatabase): Promise<Goal[]> {
  const rows = await db.goals.toArray();
  return rows.sort((a, b) => a.due_at.localeCompare(b.due_at) || a.id - b.id);
}

export async function removeGoal(db: RaquoDatabase, goalId: number): Promise<void> {
  await deleteGoal(db, goalId);
}

/** Updates a goal's title, type, course, due date, and tiny step across its child sessions without losing session progress. */
export async function updateGoal(
  db: RaquoDatabase,
  goalId: number,
  draft: GoalEditDraft,
  options: { timeZone: string },
): Promise<Goal> {
  const firstError = Object.values(validateGoalEditDraft(draft))[0];
  if (firstError !== undefined) throw new RangeError(firstError);

  const trimmedTitle = draft.title.trim();
  const tinyStep = (draft.first_tiny_step ?? '').trim();
  const dueAtIso = epochMinutesToIso(localDateTimeToEpochMinutes(draft.due_date, '23:59', options.timeZone));

  return db.transaction('rw', [db.courses, db.goals, db.tasks], async () => {
    const existing = await db.goals.get(goalId);
    if (existing === undefined) throw new Error('Goal not found');

    const courseId = draft.course_id !== undefined ? draft.course_id : existing.course_id;
    if (courseId !== null && (await db.courses.get(courseId)) === undefined) {
      throw new Error('Course not found');
    }

    const updatedGoal: Goal = {
      ...existing,
      title: trimmedTitle,
      goal_type: draft.goal_type,
      course_id: courseId,
      due_at: dueAtIso,
    };
    await db.goals.put(updatedGoal);

    const childTasks = await db.tasks.where('parent_goal_id').equals(goalId).toArray();
    for (const child of childTasks) {
      const sessionNum = child.session_index ?? 1;
      await db.tasks.put({
        ...child,
        course_id: courseId,
        due_at: dueAtIso,
        title: `${trimmedTitle} - Session ${sessionNum} of ${existing.total_sessions}`,
        first_tiny_step: draft.first_tiny_step !== undefined
          ? (tinyStep.length > 0 ? tinyStep : null)
          : child.first_tiny_step,
      });
    }
    return updatedGoal;
  });
}

/** Atomically inserts a `goals` record and its spaced child `tasks` rows linked by `parent_goal_id`. */
export async function createSpacedGoal(
  db: RaquoDatabase,
  draft: GoalDraft,
  options: CreateSpacedGoalOptions,
): Promise<CreateSpacedGoalResult> {
  const nowIso = options.nowIso ?? nowUtcIso();
  if (!isUtcIso(nowIso)) throw new RangeError('Expected valid UTC ISO-8601 timestamp');
  const todayDate = localDateOf(nowIso, options.timeZone);
  const firstError = Object.values(validateGoalDraft(draft, todayDate))[0];
  if (firstError !== undefined) throw new RangeError(firstError);

  const plan = planGoalChunks(draft, todayDate);
  const dueTime = draft.due_time && draft.due_time !== '' ? draft.due_time : '23:59';
  const dueAtIso = epochMinutesToIso(localDateTimeToEpochMinutes(draft.due_date, dueTime, options.timeZone));
  const tinyStep = (draft.first_tiny_step ?? '').trim();

  return db.transaction('rw', [db.courses, db.goals, db.tasks], async () => {
    const courseId = draft.course_id ?? null;
    if (courseId !== null && (await db.courses.get(courseId)) === undefined) {
      throw new Error('Course not found');
    }
    const goalPayload: Omit<Goal, 'id'> = {
      course_id: courseId, title: draft.title.trim(), goal_type: draft.goal_type,
      due_at: dueAtIso, total_est_minutes: draft.total_est_minutes,
      total_sessions: plan.totalSessions, created_at: nowIso,
    };
    const goalId = await db.goals.add(goalPayload);

    const tasks: Task[] = [];
    for (const chunk of plan.chunks) {
      const taskPayload: Omit<Task, 'id'> = {
        parent_goal_id: goalId, session_index: chunk.sessionIndex, course_id: courseId,
        domain: 'study', title: chunk.title, first_tiny_step: tinyStep.length > 0 ? tinyStep : null,
        due_at: dueAtIso, target_date: chunk.targetDate, est_minutes: chunk.minutes,
        remaining_minutes: chunk.minutes, actual_minutes: 0,
        energy_level: draft.energy_level ?? 'medium', context_tag: draft.context_tag ?? 'any',
        priority_weight: draft.priority_weight ?? 'high', is_heavy: 0, status: 'open',
        snoozed_until: null, created_at: nowIso, completed_at: null,
      };
      const taskId = await db.tasks.add(taskPayload);
      tasks.push({ id: taskId, ...taskPayload });
    }
    return { goal: { id: goalId, ...goalPayload }, tasks, spacingNotice: plan.spacingNotice };
  });
}
