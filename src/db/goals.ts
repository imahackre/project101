import {
  planGoalChunks, validateGoalDraft, type GoalDraft,
} from '../engine/goalChunker';
import {
  epochMinutesToIso, isUtcIso, localDateOf, localDateTimeToEpochMinutes, nowUtcIso, type UtcIso,
} from '../engine/time';
import type { RaquoDatabase } from './database';
import { deleteGoal } from './integrity';
import type { Goal, Task } from './types';

export interface CreateSpacedGoalOptions {
  timeZone: string;
  nowIso?: UtcIso;
}

export interface CreateSpacedGoalResult {
  goal: Goal;
  tasks: Task[];
  spacingNotice: string | null;
}

export async function listGoals(db: RaquoDatabase): Promise<Goal[]> {
  const rows = await db.goals.toArray();
  return rows.sort((a, b) => a.due_at.localeCompare(b.due_at) || a.id - b.id);
}

export async function removeGoal(db: RaquoDatabase, goalId: number): Promise<void> {
  await deleteGoal(db, goalId);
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
