import type { DayOfWeek, FixedBlock, Task } from '../db/types';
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
