import type { ContextTag, Course, EnergyLevel, PriorityWeight, Task, TaskDomain } from '../db/types';
import { MIN_USABLE_GAP_MINUTES } from './gapSmoke';
import { isUtcIso, isoToEpochMinutes, type UtcIso } from './time';

export const MAX_NOW_CARDS = 3;
export const STARTER_SPRINT_HEAVY_MINUTES = 15;
export const STARTER_SPRINT_OVERFLOW_MINUTES = 20;

const ENERGY_RANK: Record<EnergyLevel, number> = { low: 0, medium: 1, high: 2 };
const PRIORITY_SCORE: Record<PriorityWeight, number> = { low: 0.3, medium: 0.6, high: 1.0 };
const SCORE_EPSILON = 1e-12;

export interface ScoreBreakdown {
  urgency: number;
  energy: number;
  timeFit: number;
  priority: number;
  domainBonus: number;
  total: number;
}

export interface NowCard {
  task: Task;
  calibratedRemainingMinutes: number;
  isStarterSprint: boolean;
  suggestedMinutes: number;
  starterSprintLabel: string | null;
  score: ScoreBreakdown;
}

export interface RankNowCardsInput {
  tasks: readonly Task[];
  courses?: readonly Course[];
  nowIso: UtcIso;
  energy: EnergyLevel;
  contextTag: ContextTag;
  availableMinutes: number;
  isUsableGap?: boolean;
  maxCards?: number;
}

/** Computes urgency in [0.2, 1.0], clamping overdue tasks to 1.0 with no red guilt penalty. */
export function computeUrgency(dueAt: UtcIso | null, nowIso: UtcIso): number {
  if (dueAt === null) return 0.2;
  const hoursLeft = (isoToEpochMinutes(dueAt) - isoToEpochMinutes(nowIso)) / 60;
  if (hoursLeft <= 0) return 1.0;
  return 1 / (1 + hoursLeft / 24);
}

/** Computes energy compatibility: 1.0 exact, 0.6 easier than current energy, 0.2 harder. */
export function computeEnergyMatch(taskEnergy: EnergyLevel, currentEnergy: EnergyLevel): number {
  const taskRank = ENERGY_RANK[taskEnergy];
  const currentRank = ENERGY_RANK[currentEnergy];
  if (taskRank === currentRank) return 1.0;
  return taskRank < currentRank ? 0.6 : 0.2;
}

/** Uses min/max so tasks longer than the available gap never receive a full 1.0 fit score. */
export function computeTimeFit(calibratedRemainingMinutes: number, availableMinutes: number): number {
  if (availableMinutes <= 0 || calibratedRemainingMinutes <= 0) return 0;
  return Math.min(calibratedRemainingMinutes, availableMinutes) / Math.max(calibratedRemainingMinutes, availableMinutes);
}

export function computePriorityWeight(priority: PriorityWeight): number {
  return PRIORITY_SCORE[priority];
}

/** Routes errands down during high-energy laptop focus and up during low-energy or phone/any gaps. */
export function computeDomainBonus(domain: TaskDomain, energy: EnergyLevel, contextTag: ContextTag): number {
  if (domain === 'study') return 0;
  if (energy === 'high' && contextTag === 'laptop') return -0.15;
  if (energy === 'low' || contextTag === 'phone' || contextTag === 'any') return 0.08;
  return 0;
}

function calibrateRemainingMinutes(task: Task, multipliers: ReadonlyMap<number, number>): number {
  const raw = task.course_id !== null ? multipliers.get(task.course_id) : undefined;
  const multiplier = raw !== undefined && Number.isFinite(raw) && raw > 0 ? raw : 1.0;
  return Math.max(1, Math.round(task.remaining_minutes * multiplier));
}

function dedupeParentGoalSessions(tasks: readonly Task[]): Task[] {
  const standalone: Task[] = [];
  const byGoal = new Map<number, Task>();
  for (const task of tasks) {
    if (task.parent_goal_id === null) {
      standalone.push(task);
      continue;
    }
    const existing = byGoal.get(task.parent_goal_id);
    if (!existing) {
      byGoal.set(task.parent_goal_id, task);
      continue;
    }
    const nextIdx = task.session_index ?? Number.POSITIVE_INFINITY;
    const prevIdx = existing.session_index ?? Number.POSITIVE_INFINITY;
    if (nextIdx < prevIdx || (nextIdx === prevIdx && task.id < existing.id)) {
      byGoal.set(task.parent_goal_id, task);
    }
  }
  return [...standalone, ...byGoal.values()];
}

function compareCards(a: NowCard, b: NowCard): number {
  const scoreDiff = b.score.total - a.score.total;
  if (Math.abs(scoreDiff) > SCORE_EPSILON) return scoreDiff;
  if (a.task.due_at !== null && b.task.due_at !== null) {
    const dueDiff = Date.parse(a.task.due_at) - Date.parse(b.task.due_at);
    if (dueDiff !== 0) return dueDiff;
  } else if (a.task.due_at !== null) {
    return -1;
  } else if (b.task.due_at !== null) {
    return 1;
  }
  if (a.calibratedRemainingMinutes !== b.calibratedRemainingMinutes) {
    return a.calibratedRemainingMinutes - b.calibratedRemainingMinutes;
  }
  return a.task.id - b.task.id;
}

/** Layer 2 Stage B triage engine: hard-filters, deduplicates goal sessions, scores, and wraps top <= 3 cards. */
export function rankNowCards(input: RankNowCardsInput): NowCard[] {
  if (!isUtcIso(input.nowIso)) throw new RangeError('Expected valid UTC ISO-8601 timestamp');
  const nowMs = Date.parse(input.nowIso);
  const availableMinutes = Math.max(0, Math.floor(input.availableMinutes));
  const isUsableGap = input.isUsableGap ?? availableMinutes >= MIN_USABLE_GAP_MINUTES;
  const maxCards = Math.max(0, Math.min(MAX_NOW_CARDS, Math.floor(input.maxCards ?? MAX_NOW_CARDS)));
  if (maxCards === 0) return [];

  const multipliers = new Map<number, number>();
  for (const course of input.courses ?? []) multipliers.set(course.id, course.ema_time_multiplier);

  const surviving = input.tasks.filter((task) => {
    if (task.status !== 'open') return false;
    if (task.snoozed_until !== null) {
      if (!isUtcIso(task.snoozed_until)) return false;
      if (Date.parse(task.snoozed_until) > nowMs) return false;
    }
    const contextMatch =
      task.context_tag === 'any' || input.contextTag === 'any' || task.context_tag === input.contextTag;
    if (!contextMatch) return false;
    const calibrated = calibrateRemainingMinutes(task, multipliers);
    return isUsableGap || calibrated <= MIN_USABLE_GAP_MINUTES;
  });

  const cards = dedupeParentGoalSessions(surviving).map((task): NowCard => {
    const calibratedRemainingMinutes = calibrateRemainingMinutes(task, multipliers);
    const urgency = computeUrgency(task.due_at, input.nowIso);
    const energy = computeEnergyMatch(task.energy_level, input.energy);
    const timeFit = computeTimeFit(calibratedRemainingMinutes, availableMinutes);
    const priority = computePriorityWeight(task.priority_weight);
    const domainBonus = computeDomainBonus(task.domain, input.energy, input.contextTag);
    const total = 0.45 * urgency + 0.3 * energy + 0.15 * timeFit + 0.1 * priority + domainBonus;

    const isStarterSprint = isUsableGap && (task.is_heavy === 1 || calibratedRemainingMinutes > availableMinutes);
    const targetSprint = task.is_heavy === 1 ? STARTER_SPRINT_HEAVY_MINUTES : STARTER_SPRINT_OVERFLOW_MINUTES;
    const suggestedMinutes = isStarterSprint ? Math.min(availableMinutes, targetSprint) : calibratedRemainingMinutes;
    return {
      task,
      calibratedRemainingMinutes,
      isStarterSprint,
      suggestedMinutes,
      starterSprintLabel: isStarterSprint ? `${suggestedMinutes}m Starter Sprint` : null,
      score: { urgency, energy, timeFit, priority, domainBonus, total },
    };
  });

  return cards.sort(compareCards).slice(0, maxCards);
}
