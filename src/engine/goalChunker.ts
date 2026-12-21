import type { ContextTag, EnergyLevel, GoalType, PriorityWeight } from '../db/types';
import { addLocalDays, isLocalDate, parseHHMM, type HHMM, type LocalDate } from './time';

export const GOAL_CHUNK_TARGET_MINUTES = 35;
export const MIN_GOAL_TOTAL_MINUTES = 61;
export const MAX_GOAL_TOTAL_MINUTES = 2400;
export const TIGHT_SPACING_NOTICE = 'Not enough days to space these; some days get 2 sessions';

export interface GoalDraft {
  title: string;
  goal_type: GoalType;
  due_date: LocalDate;
  due_time?: HHMM;
  total_est_minutes: number;
  course_id?: number | null;
  energy_level?: EnergyLevel;
  context_tag?: ContextTag;
  priority_weight?: PriorityWeight;
  first_tiny_step?: string | null;
}

export interface GoalValidationErrors {
  title?: string;
  total_est_minutes?: string;
  due_date?: string;
  due_time?: string;
  first_tiny_step?: string;
}

export interface PlannedGoalChunk {
  sessionIndex: number;
  totalSessions: number;
  title: string;
  minutes: number;
  targetDate: LocalDate;
}

export interface GoalChunkPlan {
  totalSessions: number;
  chunks: PlannedGoalChunk[];
  spacingNotice: string | null;
}

function localDateUtcMs(date: LocalDate): number {
  const [y, m, d] = date.split('-').map(Number);
  return Date.UTC(y ?? 0, (m ?? 1) - 1, d ?? 1);
}

export function daysBetweenLocalDates(start: LocalDate, end: LocalDate): number {
  if (!isLocalDate(start) || !isLocalDate(end)) throw new RangeError('Expected valid YYYY-MM-DD local dates');
  return Math.round((localDateUtcMs(end) - localDateUtcMs(start)) / 86_400_000);
}

export function formatGoalDuration(minutes: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(minutes) ? minutes : 0));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return h === 0 ? `${m}m` : m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function formatGoalContrastLabel(sessionMinutes: number, totalGoalMinutes: number): string {
  return `${formatGoalDuration(sessionMinutes)} of ${formatGoalDuration(totalGoalMinutes)}`;
}

export function validateGoalDraft(draft: GoalDraft, todayDate: LocalDate): GoalValidationErrors {
  const errors: GoalValidationErrors = {};
  const title = draft.title.trim();
  if (title.length === 0) errors.title = 'Add a goal title';
  else if (title.length > 100) errors.title = 'Goal title must be 100 characters or fewer';

  const total = draft.total_est_minutes;
  if (!Number.isInteger(total) || total < MIN_GOAL_TOTAL_MINUTES || total > MAX_GOAL_TOTAL_MINUTES) {
    errors.total_est_minutes = `Goals must be between ${MIN_GOAL_TOTAL_MINUTES} and ${MAX_GOAL_TOTAL_MINUTES} minutes`;
  }
  if (!isLocalDate(draft.due_date)) {
    errors.due_date = 'Enter a valid due date (YYYY-MM-DD)';
  } else if (isLocalDate(todayDate) && daysBetweenLocalDates(todayDate, draft.due_date) < 0) {
    errors.due_date = 'Due date must be today or later';
  }
  if (draft.due_time !== undefined && draft.due_time !== '') {
    try { parseHHMM(draft.due_time); } catch { errors.due_time = 'Enter a valid time (HH:MM)'; }
  }
  if ((draft.first_tiny_step ?? '').trim().length > 160) {
    errors.first_tiny_step = 'First 2-Minute Action must be 160 characters or fewer';
  }
  return errors;
}

/** Splits an exam/project goal (>60m) into ceil(total/35) spaced sessions across [today, due_date - 1]. */
export function planGoalChunks(
  draft: Pick<GoalDraft, 'title' | 'due_date' | 'total_est_minutes'>,
  todayDate: LocalDate,
): GoalChunkPlan {
  const daysUntilDue = daysBetweenLocalDates(todayDate, draft.due_date);
  if (daysUntilDue < 0) throw new RangeError('Due date must be today or later');
  const k = Math.ceil(draft.total_est_minutes / GOAL_CHUNK_TARGET_MINUTES);
  const base = Math.floor(draft.total_est_minutes / k);
  const rem = draft.total_est_minutes % k;
  const trimmed = draft.title.trim();

  const fitsOnePerDay = daysUntilDue >= k;
  const spacingNotice = fitsOnePerDay ? null : TIGHT_SPACING_NOTICE;
  const windowDays = fitsOnePerDay || (daysUntilDue >= 1 && k <= 2 * daysUntilDue)
    ? daysUntilDue
    : daysUntilDue + 1;

  const chunks: PlannedGoalChunk[] = Array.from({ length: k }, (_, i) => {
    const offset = fitsOnePerDay
      ? (k === 1 ? 0 : Math.round((i * (windowDays - 1)) / (k - 1)))
      : Math.floor((i * windowDays) / k);
    return {
      sessionIndex: i + 1,
      totalSessions: k,
      title: `${trimmed} - Session ${i + 1} of ${k}`,
      minutes: base + (i < rem ? 1 : 0),
      targetDate: addLocalDays(todayDate, offset),
    };
  });
  return { totalSessions: k, chunks, spacingNotice };
}
