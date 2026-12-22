import type { DayOfWeek, FixedBlock, Goal, Task } from '../db/types';
import { isUtcIso, type UtcIso } from './time';

export type AppTab = 'now' | 'backlog' | 'schedule';
export type BacklogFilter = 'open' | 'snoozed' | 'done';
export type ScheduleVisibility = 'active' | 'all';

export const BACKLOG_FILTERS: readonly BacklogFilter[] = ['open', 'snoozed', 'done'];
export const WEEKDAY_LABELS: readonly string[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export interface BacklogPartitions {
  open: Task[];
  snoozed: Task[];
  done: Task[];
  counts: Record<BacklogFilter, number>;
  total: number;
}

export interface BacklogEmptyCopy {
  heading: string;
  message: string;
  ctaLabel: string;
}

export interface DayBlockGroup {
  dayOfWeek: DayOfWeek;
  label: string;
  blocks: FixedBlock[];
}

export interface WeeklyScheduleViewModel {
  groups: DayBlockGroup[];
  activeCount: number;
  pausedCount: number;
  totalCount: number;
}

function compareOpenTasks(a: Task, b: Task): number {
  if (a.due_at !== null && b.due_at !== null) {
    return a.due_at.localeCompare(b.due_at) || a.created_at.localeCompare(b.created_at) || a.id - b.id;
  }
  if (a.due_at !== null) return -1;
  if (b.due_at !== null) return 1;
  return a.created_at.localeCompare(b.created_at) || a.id - b.id;
}

function compareDoneTasks(a: Task, b: Task): number {
  if (a.completed_at !== null && b.completed_at !== null) {
    return b.completed_at.localeCompare(a.completed_at) || b.id - a.id;
  }
  if (a.completed_at !== null) return -1;
  if (b.completed_at !== null) return 1;
  return b.id - a.id;
}

/** Partitions tasks into vertical Backlog filter tabs (`open`, active `snoozed`, `done`), excluding archived items. */
export function partitionBacklogTasks(tasks: readonly Task[], nowIso: UtcIso): BacklogPartitions {
  if (!isUtcIso(nowIso)) throw new RangeError('Expected valid UTC ISO-8601 timestamp');
  const open: Task[] = [];
  const snoozed: Task[] = [];
  const done: Task[] = [];

  for (const task of tasks) {
    if (task.status === 'done') {
      done.push(task);
    } else if (task.status === 'open') {
      if (task.snoozed_until !== null && task.snoozed_until > nowIso) snoozed.push(task);
      else open.push(task);
    }
  }

  open.sort(compareOpenTasks);
  snoozed.sort((a, b) => (a.snoozed_until ?? '').localeCompare(b.snoozed_until ?? '') || a.id - b.id);
  done.sort(compareDoneTasks);

  return {
    open,
    snoozed,
    done,
    counts: { open: open.length, snoozed: snoozed.length, done: done.length },
    total: open.length + snoozed.length + done.length,
  };
}

export type BacklogSessionState = 'done' | 'available' | 'snoozed' | 'locked';

export interface BacklogGoalSessionItem {
  task: Task;
  sessionNumber: number;
  totalSessions: number;
  state: BacklogSessionState;
  lockedBySessionNumber: number | null;
}

export interface BacklogGoalGroupEntry {
  kind: 'goal';
  goalId: number;
  title: string;
  goalType: Goal['goal_type'];
  courseId: number | null;
  dueAt: UtcIso | null;
  createdAt: UtcIso;
  latestCompletedAt: UtcIso | null;
  snoozedUntil: UtcIso | null;
  totalMinutes: number;
  remainingMinutes: number;
  doneCount: number;
  totalSessions: number;
  nextAvailableSession: Task | null;
  sessions: BacklogGoalSessionItem[];
}

export interface BacklogStandaloneEntry {
  kind: 'task';
  task: Task;
}

export type BacklogDisplayEntry = BacklogStandaloneEntry | BacklogGoalGroupEntry;

export interface BacklogDisplayModel {
  open: BacklogDisplayEntry[];
  snoozed: BacklogDisplayEntry[];
  done: BacklogDisplayEntry[];
  counts: Record<BacklogFilter, number>;
  total: number;
}

const SESSION_TITLE_SUFFIX_RE = /\s*-\s*Session\s+\d+\s+of\s+\d+$/i;

function entryDueAt(entry: BacklogDisplayEntry): UtcIso | null {
  return entry.kind === 'task' ? entry.task.due_at : entry.dueAt;
}

function entryCreatedAt(entry: BacklogDisplayEntry): UtcIso {
  return entry.kind === 'task' ? entry.task.created_at : entry.createdAt;
}

function entryId(entry: BacklogDisplayEntry): number {
  return entry.kind === 'task' ? entry.task.id : entry.goalId;
}

function compareOpenEntries(a: BacklogDisplayEntry, b: BacklogDisplayEntry): number {
  const aDue = entryDueAt(a);
  const bDue = entryDueAt(b);
  if (aDue !== null && bDue !== null) {
    return aDue.localeCompare(bDue) || entryCreatedAt(a).localeCompare(entryCreatedAt(b)) || entryId(a) - entryId(b);
  }
  if (aDue !== null) return -1;
  if (bDue !== null) return 1;
  return entryCreatedAt(a).localeCompare(entryCreatedAt(b)) || entryId(a) - entryId(b);
}

function entryCompletedAt(entry: BacklogDisplayEntry): UtcIso | null {
  return entry.kind === 'task' ? entry.task.completed_at : entry.latestCompletedAt;
}

function compareDoneEntries(a: BacklogDisplayEntry, b: BacklogDisplayEntry): number {
  const aDone = entryCompletedAt(a);
  const bDone = entryCompletedAt(b);
  if (aDone !== null && bDone !== null) {
    return bDone.localeCompare(aDone) || entryId(b) - entryId(a);
  }
  if (aDone !== null) return -1;
  if (bDone !== null) return 1;
  return entryId(b) - entryId(a);
}

function entrySnoozedUntil(entry: BacklogDisplayEntry): string {
  return entry.kind === 'task' ? (entry.task.snoozed_until ?? '') : (entry.snoozedUntil ?? '');
}

/** Checks whether a split goal session is unlocked (all earlier sessions of the same goal are done). */
export function isGoalSessionUnlocked(task: Task, allTasks: readonly Task[]): boolean {
  if (task.parent_goal_id === null) return true;
  const targetIdx = task.session_index ?? Number.POSITIVE_INFINITY;
  for (const sibling of allTasks) {
    if (sibling.parent_goal_id !== task.parent_goal_id || sibling.status === 'archived') continue;
    const siblingIdx = sibling.session_index ?? Number.POSITIVE_INFINITY;
    if (siblingIdx < targetIdx && sibling.status !== 'done') return false;
  }
  return true;
}

/**
 * Groups split goal sessions under a single collapsible main goal entry in Backlog,
 * enforcing strict sequential session availability (session N unlocks only when session N-1 is done).
 */
export function buildBacklogDisplayModel(
  tasks: readonly Task[],
  goals: readonly Goal[],
  nowIso: UtcIso,
): BacklogDisplayModel {
  if (!isUtcIso(nowIso)) throw new RangeError('Expected valid UTC ISO-8601 timestamp');

  const goalsById = new Map(goals.map((g) => [g.id, g]));
  const open: BacklogDisplayEntry[] = [];
  const snoozed: BacklogDisplayEntry[] = [];
  const done: BacklogDisplayEntry[] = [];
  const goalBuckets = new Map<number, Task[]>();

  for (const task of tasks) {
    if (task.status === 'archived') continue;
    if (task.parent_goal_id !== null) {
      const bucket = goalBuckets.get(task.parent_goal_id);
      if (bucket) bucket.push(task);
      else goalBuckets.set(task.parent_goal_id, [task]);
      continue;
    }
    const entry: BacklogStandaloneEntry = { kind: 'task', task };
    if (task.status === 'done') {
      done.push(entry);
    } else if (task.snoozed_until !== null && task.snoozed_until > nowIso) {
      snoozed.push(entry);
    } else {
      open.push(entry);
    }
  }

  for (const [goalId, rawSessions] of goalBuckets.entries()) {
    const sorted = [...rawSessions].sort(
      (a, b) => (a.session_index ?? Number.POSITIVE_INFINITY) - (b.session_index ?? Number.POSITIVE_INFINITY)
        || a.id - b.id,
    );
    const goal = goalsById.get(goalId);
    const totalSessions = Math.max(goal?.total_sessions ?? 0, sorted.length);
    const sessions: BacklogGoalSessionItem[] = [];

    let doneCount = 0;
    let totalMinutes = 0;
    let remainingMinutes = 0;
    let blockingSessionNumber: number | null = null;
    let nextAvailableSession: Task | null = null;
    let firstIncompleteState: 'available' | 'snoozed' | null = null;
    let snoozedUntil: UtcIso | null = null;
    let latestCompletedAt: UtcIso | null = null;

    sorted.forEach((task, idx) => {
      const sessionNumber = task.session_index ?? (idx + 1);
      totalMinutes += task.est_minutes;

      let state: BacklogSessionState;
      let lockedBySessionNumber: number | null = null;

      if (task.status === 'done') {
        state = 'done';
        doneCount += 1;
        if (task.completed_at !== null && (latestCompletedAt === null || task.completed_at > latestCompletedAt)) {
          latestCompletedAt = task.completed_at;
        }
      } else {
        remainingMinutes += task.remaining_minutes;
        if (blockingSessionNumber === null) {
          if (task.snoozed_until !== null && task.snoozed_until > nowIso) {
            state = 'snoozed';
            firstIncompleteState = 'snoozed';
            snoozedUntil = task.snoozed_until;
          } else {
            state = 'available';
            firstIncompleteState = 'available';
            nextAvailableSession = task;
          }
          blockingSessionNumber = sessionNumber;
        } else {
          state = 'locked';
          lockedBySessionNumber = blockingSessionNumber;
        }
      }

      sessions.push({ task, sessionNumber, totalSessions, state, lockedBySessionNumber });
    });

    const firstTask = sorted[0];
    const fallbackTitle = firstTask ? firstTask.title.replace(SESSION_TITLE_SUFFIX_RE, '').trim() : `Goal ${goalId}`;
    const entry: BacklogGoalGroupEntry = {
      kind: 'goal',
      goalId,
      title: goal?.title ?? (fallbackTitle || `Goal ${goalId}`),
      goalType: goal?.goal_type ?? 'exam',
      courseId: goal?.course_id ?? firstTask?.course_id ?? null,
      dueAt: goal?.due_at ?? firstTask?.due_at ?? null,
      createdAt: goal?.created_at ?? firstTask?.created_at ?? nowIso,
      latestCompletedAt,
      snoozedUntil,
      totalMinutes: goal?.total_est_minutes ?? totalMinutes,
      remainingMinutes,
      doneCount,
      totalSessions,
      nextAvailableSession,
      sessions,
    };

    if (doneCount === sorted.length) {
      done.push(entry);
    } else if (firstIncompleteState === 'snoozed') {
      snoozed.push(entry);
    } else {
      open.push(entry);
    }
  }

  open.sort(compareOpenEntries);
  snoozed.sort((a, b) => entrySnoozedUntil(a).localeCompare(entrySnoozedUntil(b)) || entryId(a) - entryId(b));
  done.sort(compareDoneEntries);

  return {
    open,
    snoozed,
    done,
    counts: { open: open.length, snoozed: snoozed.length, done: done.length },
    total: open.length + snoozed.length + done.length,
  };
}

/** Calm, guilt-free empty-state copy for Backlog filter tabs (`US-14`, `NFR-10`). */
export function getBacklogEmptyCopy(filter: BacklogFilter): BacklogEmptyCopy {
  if (filter === 'open') {
    return {
      heading: 'No open tasks',
      message: 'Your backlog is clear. Add a study task, errand, or exam goal whenever something comes up.',
      ctaLabel: '+ Quick Capture',
    };
  }
  if (filter === 'snoozed') {
    return {
      heading: 'No snoozed tasks',
      message: 'Items you tap Not Now on pause here for 2 hours and can be unsnoozed in one tap.',
      ctaLabel: '+ Quick Capture',
    };
  }
  return {
    heading: 'No completed tasks yet',
    message: 'Finished tasks and focus sessions appear here as a calm record of your progress.',
    ctaLabel: '+ Quick Capture',
  };
}

/** Groups weekly fixed blocks Mon-Sun sorted chronologically, defaulting to active blocks only (`US-14`, `US-05`). */
export function buildWeeklyScheduleView(
  blocks: readonly FixedBlock[],
  visibility: ScheduleVisibility = 'active',
): WeeklyScheduleViewModel {
  let activeCount = 0;
  let pausedCount = 0;
  const buckets: FixedBlock[][] = [[], [], [], [], [], [], []];

  for (const block of blocks) {
    if (block.is_active === 1) activeCount += 1;
    else pausedCount += 1;
    if (visibility === 'active' && block.is_active === 0) continue;
    buckets[block.day_of_week]?.push(block);
  }

  const groups: DayBlockGroup[] = [];
  for (let day = 0; day < 7; day += 1) {
    const dayBlocks = buckets[day] ?? [];
    if (dayBlocks.length === 0) continue;
    dayBlocks.sort((a, b) => a.start_time.localeCompare(b.start_time) || a.end_time.localeCompare(b.end_time) || a.id - b.id);
    groups.push({
      dayOfWeek: day as DayOfWeek,
      label: WEEKDAY_LABELS[day] ?? 'Mon',
      blocks: dayBlocks,
    });
  }

  return { groups, activeCount, pausedCount, totalCount: blocks.length };
}
