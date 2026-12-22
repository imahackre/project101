import { isUtcIso, localDateOf, localDayOfWeek, nowUtcIso, type HHMM, type UtcIso } from '../engine/time';
import { ensureCourseForScheduleClassInTx } from './courses';
import { createDefaultUserSettings, type RaquoDatabase } from './database';
import { validateFixedBlockDraft, type FixedBlockValidationErrors } from './fixedBlocks';
import { validateQuickCaptureDraft } from './tasks';
import type {
  ContextTag, EnergyLevel, FixedBlock, LocationTag, Task, TaskDomain, UserSettings,
} from './types';

export const MAX_ONBOARDING_TASKS = 2;
export const DEFAULT_ONBOARDING_TASK_MINUTES = 30;

export interface OnboardingNextClassDraft {
  title: string;
  start_time: HHMM;
  end_time: HHMM;
  location_tag?: LocationTag;
}

export interface OnboardingTaskDraft {
  title: string;
  est_minutes?: number;
  domain?: TaskDomain;
  energy_level?: EnergyLevel;
  context_tag?: ContextTag;
  first_tiny_step?: string | null;
}

export interface OnboardingContextInput {
  nextClass?: OnboardingNextClassDraft | null;
  tasks?: readonly OnboardingTaskDraft[];
  timeZone: string;
  nowIso?: UtcIso;
}

export interface OnboardingValidationErrors {
  nextClass?: FixedBlockValidationErrors;
  tasks?: string;
  taskErrors?: Record<number, string>;
}

export interface CompleteOnboardingResult {
  settings: UserSettings;
  addedBlock: FixedBlock | null;
  addedTasks: Task[];
}

export function validateOnboardingContext(
  input: Pick<OnboardingContextInput, 'nextClass' | 'tasks'>,
): OnboardingValidationErrors {
  const errors: OnboardingValidationErrors = {};
  if (input.nextClass && input.nextClass.title.trim().length > 0) {
    const classErrors = validateFixedBlockDraft({
      title: input.nextClass.title,
      block_type: 'class',
      day_of_week: 0,
      start_time: input.nextClass.start_time,
      end_time: input.nextClass.end_time,
      location_tag: input.nextClass.location_tag ?? 'campus',
    });
    if (Object.keys(classErrors).length > 0) errors.nextClass = classErrors;
  }

  const nonEmpty: Array<{ idx: number; draft: OnboardingTaskDraft }> = [];
  (input.tasks ?? []).forEach((draft, idx) => {
    if (draft.title.trim().length > 0) nonEmpty.push({ idx, draft });
  });
  if (nonEmpty.length > MAX_ONBOARDING_TASKS) {
    errors.tasks = `Add up to ${MAX_ONBOARDING_TASKS} starter tasks during onboarding`;
  }
  const taskErrors: Record<number, string> = {};
  for (const { idx, draft } of nonEmpty) {
    const firstErr = Object.values(validateQuickCaptureDraft({
      title: draft.title,
      est_minutes: draft.est_minutes ?? DEFAULT_ONBOARDING_TASK_MINUTES,
      first_tiny_step: draft.first_tiny_step,
    }))[0];
    if (firstErr !== undefined) taskErrors[idx] = firstErr;
  }
  if (Object.keys(taskErrors).length > 0) errors.taskErrors = taskErrors;
  return errors;
}

function firstErrorMessage(errors: OnboardingValidationErrors): string | undefined {
  if (errors.nextClass) return Object.values(errors.nextClass)[0];
  if (errors.tasks) return errors.tasks;
  if (errors.taskErrors) return Object.values(errors.taskErrors)[0];
  return undefined;
}

/** Atomically saves optional today's next class, 0-2 starter tasks, and flips `onboarding_completed` to 1. */
export async function completeOnboardingContext(
  db: RaquoDatabase,
  input: OnboardingContextInput,
): Promise<CompleteOnboardingResult> {
  const firstErr = firstErrorMessage(validateOnboardingContext(input));
  if (firstErr !== undefined) throw new RangeError(firstErr);
  const nowIso = input.nowIso ?? nowUtcIso();
  if (!isUtcIso(nowIso)) throw new RangeError('Expected valid UTC ISO-8601 timestamp');
  const todayDow = localDayOfWeek(localDateOf(nowIso, input.timeZone));

  return db.transaction('rw', [db.user_settings, db.fixed_blocks, db.courses, db.tasks], async () => {
    let addedBlock: FixedBlock | null = null;
    if (input.nextClass && input.nextClass.title.trim().length > 0) {
      const title = input.nextClass.title.trim();
      const course = await ensureCourseForScheduleClassInTx(db, title, nowIso);
      const payload: Omit<FixedBlock, 'id'> = {
        course_id: course.id, title, block_type: 'class',
        day_of_week: todayDow, start_time: input.nextClass.start_time, end_time: input.nextClass.end_time,
        location_tag: input.nextClass.location_tag ?? 'campus', is_active: 1,
      };
      const id = await db.fixed_blocks.add(payload);
      addedBlock = { id, ...payload };
    }

    const addedTasks: Task[] = [];
    for (const draft of input.tasks ?? []) {
      const title = draft.title.trim();
      if (title.length === 0) continue;
      const est = draft.est_minutes ?? DEFAULT_ONBOARDING_TASK_MINUTES;
      const step = (draft.first_tiny_step ?? '').trim();
      const payload: Omit<Task, 'id'> = {
        parent_goal_id: null, session_index: null, course_id: null,
        domain: draft.domain ?? 'study', title, first_tiny_step: step.length > 0 ? step : null,
        due_at: null, target_date: null, est_minutes: est, remaining_minutes: est, actual_minutes: 0,
        energy_level: draft.energy_level ?? 'medium', context_tag: draft.context_tag ?? 'any',
        priority_weight: 'medium', is_heavy: 0, status: 'open', snoozed_until: null,
        created_at: nowIso, completed_at: null,
      };
      const id = await db.tasks.add(payload);
      addedTasks.push({ id, ...payload });
    }

    const base = (await db.user_settings.get(1)) ?? createDefaultUserSettings(nowIso);
    const settings: UserSettings = { ...base, id: 1, onboarding_completed: 1, updated_at: nowIso };
    await db.user_settings.put(settings);
    return { settings, addedBlock, addedTasks };
  });
}

/** Returns true once the student has completed or logged partial progress on at least one focus block (US-02 AC 3). */
export async function hasCompletedFirstFocusBlock(db: RaquoDatabase): Promise<boolean> {
  const events = await db.task_events.toArray();
  const startedTaskIds = new Set(
    events.filter((e) => e.event_category === 'task' && e.action === 'started' && e.task_id !== null).map((e) => e.task_id),
  );
  return events.some(
    (e) => e.event_category === 'task'
      && (e.action === 'partial'
        || (e.action === 'completed' && (e.minutes_logged > 0 || (e.task_id !== null && startedTaskIds.has(e.task_id))))),
  );
}
