import type { ContextTag, EnergyLevel, TaskEvent } from '../db/types';
import { isUtcIso, localDateOf, type UtcIso } from './time';

export const CAMPUS_WALK_MIN_GAP_MINUTES = 15;
export const CAMPUS_WALK_DURATION_MINUTES = 10;
export const HOME_WORKOUT_MIN_GAP_MINUTES = 40;
export const HOME_WORKOUT_DURATION_MINUTES = 35;

export type MovementCardKind = 'campus_walk' | 'home_workout';

export interface MovementCard {
  kind: MovementCardKind;
  badge: string;
  title: string;
  subtitle: string;
  firstTinyStep: string;
  suggestedMinutes: number;
}

export interface SelectMovementCardInput {
  energy: EnergyLevel;
  contextTag: ContextTag;
  availableMinutes: number;
  events: readonly TaskEvent[];
  nowIso: UtcIso;
  timeZone: string;
  suppressed?: boolean;
}

/** True when any `movement` event (`completed` or `snoozed` / Not today) was already recorded on today's local date. */
export function hasMovementEventToday(
  events: readonly TaskEvent[],
  nowIso: UtcIso,
  timeZone: string,
): boolean {
  if (!isUtcIso(nowIso)) throw new RangeError('Expected valid UTC ISO-8601 timestamp');
  const todayDate = localDateOf(nowIso, timeZone);
  const nowMs = Date.parse(nowIso);
  return events.some(
    (ev) => ev.event_category === 'movement'
      && isUtcIso(ev.created_at)
      && Date.parse(ev.created_at) <= nowMs
      && localDateOf(ev.created_at, timeZone) === todayDate,
  );
}

/** Injects an optional 10m Campus Walk (gap>=15m) or 35m Home Workout (gap>=40m) when energy is low (`US-09`). */
export function selectMovementResetCard(input: SelectMovementCardInput): MovementCard | null {
  const loggedToday = hasMovementEventToday(input.events, input.nowIso, input.timeZone);
  if (input.suppressed || input.energy !== 'low' || loggedToday) return null;
  if (input.contextTag === 'campus' && input.availableMinutes >= CAMPUS_WALK_MIN_GAP_MINUTES) {
    return {
      kind: 'campus_walk',
      badge: 'Movement Reset',
      title: '10m Campus Walk',
      subtitle: 'Low energy on campus - a 10m brisk walk refreshes attention without crowding your gap.',
      firstTinyStep: 'Step outside, leave your screen behind, and walk a quick 10-minute loop.',
      suggestedMinutes: CAMPUS_WALK_DURATION_MINUTES,
    };
  }
  if (input.contextTag === 'home' && input.availableMinutes >= HOME_WORKOUT_MIN_GAP_MINUTES) {
    return {
      kind: 'home_workout',
      badge: 'Movement Reset',
      title: '35m Home Workout',
      subtitle: 'Low energy at home with a 40m+ window - 20m moderate exercise plus warm-up and cooldown.',
      firstTinyStep: 'Put on workout shoes or roll out a mat and start a 5-minute warm-up.',
      suggestedMinutes: HOME_WORKOUT_DURATION_MINUTES,
    };
  }
  return null;
}
