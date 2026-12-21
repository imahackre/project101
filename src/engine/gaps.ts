import type { BlockException, FixedBlock } from '../db/types';
import { expandFixedBlocks72h, mergeBusyIntervals, type BusyInterval } from './expander';
import { MIN_USABLE_GAP_MINUTES } from './gapSmoke';
import {
  addLocalDays, epochMinutesToIso, isoToEpochMinutes, localDateTimeToEpochMinutes,
  parseHHMM, toLocalParts, type EpochMinute, type HHMM, type UtcIso,
} from './time';

const EARLY_MORNING_CUTOFF_MINUTES = 360;

export interface FreeGap {
  startMinute: EpochMinute; endMinute: EpochMinute; durationMinutes: number;
  startIso: UtcIso; endIso: UtcIso;
}
export interface TodayFreeGapsResult {
  nowMinute: EpochMinute; bedtimeCutoffMinute: EpochMinute;
  busy: BusyInterval[]; gaps: FreeGap[]; totalFreeMinutes: number;
}
export interface ComputeTodayFreeGapsInput {
  nowIso: UtcIso; timeZone: string; targetBedtime: HHMM;
  fixedBlocks: readonly FixedBlock[]; exceptions: readonly BlockException[];
}

/** Resolves tonight's bedtime cutoff in UTC epoch minutes (advances post-midnight bedtimes < 06:00). */
export function resolveBedtimeCutoffMinute(nowIso: UtcIso, targetBedtime: HHMM, timeZone: string): EpochMinute {
  const local = toLocalParts(nowIso, timeZone);
  const bedMin = parseHHMM(targetBedtime);
  const cutoffDate = bedMin < EARLY_MORNING_CUTOFF_MINUTES && parseHHMM(local.time) >= EARLY_MORNING_CUTOFF_MINUTES
    ? addLocalDays(local.date, 1)
    : local.date;
  return localDateTimeToEpochMinutes(cutoffDate, targetBedtime, timeZone);
}

/** Layer 1 Rolling-Horizon Gap Finder: subtracts merged busy blocks and drops gaps < 10m. */
export function computeFreeGapsInWindow(
  windowStartMinute: EpochMinute,
  windowEndMinute: EpochMinute,
  busyIntervals: readonly BusyInterval[],
): FreeGap[] {
  if (windowEndMinute <= windowStartMinute) return [];
  const merged = mergeBusyIntervals(busyIntervals.map((b) => ({
    startMinute: Math.max(b.startMinute, windowStartMinute),
    endMinute: Math.min(b.endMinute, windowEndMinute),
    sourceBlockIds: b.sourceBlockIds,
  })));
  const gaps: FreeGap[] = [];
  let cursor = windowStartMinute;
  const pushIfUsable = (start: EpochMinute, end: EpochMinute) => {
    const durationMinutes = end - start;
    if (durationMinutes < MIN_USABLE_GAP_MINUTES) return;
    gaps.push({
      startMinute: start, endMinute: end, durationMinutes,
      startIso: epochMinutesToIso(start), endIso: epochMinutesToIso(end),
    });
  };
  for (const busy of merged) {
    pushIfUsable(cursor, busy.startMinute);
    cursor = Math.max(cursor, busy.endMinute);
  }
  pushIfUsable(cursor, windowEndMinute);
  return gaps;
}

export function computeTodayFreeGaps(input: ComputeTodayFreeGapsInput): TodayFreeGapsResult {
  const nowMinute = isoToEpochMinutes(input.nowIso);
  const bedtimeCutoffMinute = resolveBedtimeCutoffMinute(input.nowIso, input.targetBedtime, input.timeZone);
  if (bedtimeCutoffMinute <= nowMinute) {
    return { nowMinute, bedtimeCutoffMinute, busy: [], gaps: [], totalFreeMinutes: 0 };
  }
  const expanded = expandFixedBlocks72h({
    nowIso: input.nowIso, timeZone: input.timeZone,
    fixedBlocks: input.fixedBlocks, exceptions: input.exceptions,
    horizonMinutes: bedtimeCutoffMinute - nowMinute,
  });
  const gaps = computeFreeGapsInWindow(nowMinute, bedtimeCutoffMinute, expanded.merged);
  return {
    nowMinute, bedtimeCutoffMinute, busy: expanded.merged, gaps,
    totalFreeMinutes: gaps.reduce((sum, gap) => sum + gap.durationMinutes, 0),
  };
}
