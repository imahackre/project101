import type { Task, TaskEvent } from '../db/types';
import { resolveBedtimeCutoffMinute } from './gaps';
import { selectMovementResetCard, type MovementCard } from './movement';
import { formatTime12h, isUtcIso, isoToEpochMinutes, localDateOf, type HHMM, type UtcIso } from './time';
import { MAX_NOW_CARDS, rankNowCards, type NowCard, type RankNowCardsInput } from './triage';

export const BEDTIME_PROTECTION_MINUTES = 60;
export const RECOVERY_FOCUS_THRESHOLD_MINUTES = 45;
export const RECOVERY_BREAK_RESET_GAP_MINUTES = 15;
export const DEFAULT_RECOVERY_BREAK_MINUTES = 10;

export type GuardrailCardKind = 'nightly_reset' | 'recovery_break';

export interface GuardrailCard {
  kind: GuardrailCardKind; badge: string; title: string; subtitle: string;
  firstTinyStep: string; suggestedMinutes: number;
}
export interface GuardrailState {
  bedtimeActive: boolean; recoveryActive: boolean; minutesToBedtime: number;
  continuousHighFocusMinutes: number; suppressHighEnergyStudy: boolean; activeKind: GuardrailCardKind | null;
}
export interface EvaluateGuardrailsInput {
  nowIso: UtcIso; timeZone: string; targetBedtime: HHMM; anchorWakeEarliest?: HHMM;
  events: readonly TaskEvent[]; tasks: readonly Task[];
}
export interface BuildGuardedNowDeckInput extends RankNowCardsInput {
  timeZone: string; targetBedtime: HHMM; anchorWakeEarliest?: HHMM;
  events: readonly TaskEvent[]; allTasks?: readonly Task[];
}
export interface GuardedNowDeckResult {
  guardrailCard: GuardrailCard | null; movementCard: MovementCard | null; taskCards: NowCard[]; state: GuardrailState;
}

const isHighFocusStudy = (task: Task | undefined): boolean =>
  task !== undefined && task.domain === 'study' && task.energy_level === 'high';

/** Sums uninterrupted high-energy study minutes logged today, resetting on completed breaks/movement or >=15m idle gaps. */
export function computeContinuousHighFocusMinutes(input: {
  events: readonly TaskEvent[]; tasks: readonly Task[]; nowIso: UtcIso; timeZone: string;
}): number {
  if (!isUtcIso(input.nowIso)) throw new RangeError('Expected valid UTC ISO-8601 timestamp');
  const todayDate = localDateOf(input.nowIso, input.timeZone);
  const nowMs = Date.parse(input.nowIso);
  const tasksById = new Map(input.tasks.map((t) => [t.id, t]));
  const resetGapMs = RECOVERY_BREAK_RESET_GAP_MINUTES * 60_000;

  const todayEvents = input.events
    .filter((ev) => isUtcIso(ev.created_at) && Date.parse(ev.created_at) <= nowMs && localDateOf(ev.created_at, input.timeZone) === todayDate)
    .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id - b.id);

  let continuous = 0;
  let lastHighEndMs: number | null = null;
  for (const ev of todayEvents) {
    if ((ev.event_category === 'break' || ev.event_category === 'movement') && ev.action === 'completed') {
      continuous = 0;
      lastHighEndMs = null;
      continue;
    }
    if (ev.event_category === 'task' && (ev.action === 'completed' || ev.action === 'partial') && ev.minutes_logged > 0) {
      const task = ev.task_id !== null ? tasksById.get(ev.task_id) : undefined;
      if (!isHighFocusStudy(task)) continue;
      const endMs = Date.parse(ev.created_at);
      const startMs = endMs - ev.minutes_logged * 60_000;
      if (lastHighEndMs !== null && startMs - lastHighEndMs >= resetGapMs) continuous = 0;
      continuous += ev.minutes_logged;
      lastHighEndMs = Math.max(lastHighEndMs ?? endMs, endMs);
    }
  }
  if (lastHighEndMs !== null && nowMs - lastHighEndMs >= resetGapMs) return 0;
  return continuous;
}

export function evaluateGuardrails(input: EvaluateGuardrailsInput): GuardrailState {
  const minutesToBedtime = resolveBedtimeCutoffMinute(
    input.nowIso, input.targetBedtime, input.timeZone, input.anchorWakeEarliest,
  ) - isoToEpochMinutes(input.nowIso);
  const bedtimeActive = minutesToBedtime <= BEDTIME_PROTECTION_MINUTES;
  const continuousHighFocusMinutes = computeContinuousHighFocusMinutes(input);
  const recoveryActive = continuousHighFocusMinutes >= RECOVERY_FOCUS_THRESHOLD_MINUTES;
  const activeKind: GuardrailCardKind | null = bedtimeActive ? 'nightly_reset' : recoveryActive ? 'recovery_break' : null;
  return {
    bedtimeActive, recoveryActive, minutesToBedtime, continuousHighFocusMinutes,
    suppressHighEnergyStudy: bedtimeActive || recoveryActive, activeKind,
  };
}

/** Layer 2 Stage A + Stage B: enforces bedtime/recovery guardrails before ranking up to 3 total cards. */
export function buildGuardedNowDeck(input: BuildGuardedNowDeckInput): GuardedNowDeckResult {
  const state = evaluateGuardrails({
    nowIso: input.nowIso, timeZone: input.timeZone, targetBedtime: input.targetBedtime,
    anchorWakeEarliest: input.anchorWakeEarliest,
    events: input.events, tasks: input.allTasks ?? input.tasks,
  });
  const guardrailCard: GuardrailCard | null = state.activeKind === 'nightly_reset'
    ? {
      kind: 'nightly_reset', badge: 'Bedtime Protection', title: 'Nightly Reset',
      subtitle: `Within 60m of your ${formatTime12h(input.targetBedtime)} bedtime. High-focus study is paused for tonight.`,
      firstTinyStep: 'Close study tabs, glance at tomorrow calmly, and start winding down.',
      suggestedMinutes: DEFAULT_RECOVERY_BREAK_MINUTES,
    }
    : state.activeKind === 'recovery_break'
      ? {
        kind: 'recovery_break', badge: 'Cognitive Recovery', title: '10-15m Recovery Break',
        subtitle: `${state.continuousHighFocusMinutes}m of continuous high-focus study logged. Step away briefly before the next block.`,
        firstTinyStep: 'Stand up, drink water, and look away from screens for 10 minutes.',
        suggestedMinutes: DEFAULT_RECOVERY_BREAK_MINUTES,
      }
      : null;

  const movementCard = selectMovementResetCard({
    energy: input.energy, contextTag: input.contextTag, availableMinutes: input.availableMinutes,
    events: input.events, nowIso: input.nowIso, timeZone: input.timeZone, suppressed: guardrailCard !== null,
  });
  const candidateTasks = state.suppressHighEnergyStudy
    ? input.tasks.filter((t) => !isHighFocusStudy(t))
    : input.tasks;
  const limit = Math.max(0, Math.min(MAX_NOW_CARDS, Math.floor(input.maxCards ?? MAX_NOW_CARDS)));
  const reserved = (guardrailCard ? 1 : 0) + (movementCard ? 1 : 0);
  const taskCards = rankNowCards({
    ...input, tasks: candidateTasks, maxCards: Math.max(0, limit - reserved),
  });
  return { guardrailCard, movementCard, taskCards, state };
}
