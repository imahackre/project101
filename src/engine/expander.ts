import type { BlockException, BlockType, FixedBlock, LocationTag } from '../db/types';
import {
  addLocalDays, epochMinutesToIso, isoToEpochMinutes, localDateOf,
  localDateTimeToEpochMinutes, localDayOfWeek, parseHHMM,
  type EpochMinute, type LocalDate, type UtcIso,
} from './time';

export const ROLLING_HORIZON_HOURS = 72;
export const ROLLING_HORIZON_MINUTES = ROLLING_HORIZON_HOURS * 60;

export interface ExpandedBlockOccurrence {
  fixedBlockId: number;
  courseId: number | null;
  title: string;
  blockType: BlockType;
  locationTag: LocationTag;
  localDate: LocalDate;
  startMinute: EpochMinute;
  endMinute: EpochMinute;
  startIso: UtcIso;
  endIso: UtcIso;
  wasRescheduled: boolean;
}

export interface BusyInterval {
  startMinute: EpochMinute;
  endMinute: EpochMinute;
  startIso: UtcIso;
  endIso: UtcIso;
  sourceBlockIds: number[];
}

export interface ExpansionResult {
  windowStartMinute: EpochMinute;
  windowEndMinute: EpochMinute;
  windowStartIso: UtcIso;
  windowEndIso: UtcIso;
  occurrences: ExpandedBlockOccurrence[];
  merged: BusyInterval[];
}

export interface ExpandFixedBlocksInput {
  nowIso: UtcIso;
  timeZone: string;
  fixedBlocks: readonly FixedBlock[];
  exceptions: readonly BlockException[];
  horizonMinutes?: number;
}

function indexExceptions(exceptions: readonly BlockException[]): Map<string, BlockException> {
  const byKey = new Map<string, BlockException>();
  for (const ex of exceptions) {
    const key = `${ex.fixed_block_id}:${ex.exception_date}`;
    const prev = byKey.get(key);
    if (!prev || ex.created_at > prev.created_at || (ex.created_at === prev.created_at && ex.id > prev.id)) {
      byKey.set(key, ex);
    }
  }
  return byKey;
}

/** Sorts and merges overlapping or adjacent busy intervals without mutating inputs. */
export function mergeBusyIntervals(
  intervals: readonly { startMinute: EpochMinute; endMinute: EpochMinute; sourceBlockIds?: readonly number[] }[],
): BusyInterval[] {
  const sorted = intervals
    .filter((iv) => iv.endMinute > iv.startMinute)
    .map((iv) => ({ startMinute: iv.startMinute, endMinute: iv.endMinute, ids: [...(iv.sourceBlockIds ?? [])] }))
    .sort((a, b) => a.startMinute - b.startMinute || a.endMinute - b.endMinute);

  const acc: { startMinute: EpochMinute; endMinute: EpochMinute; ids: Set<number> }[] = [];
  for (const iv of sorted) {
    const prev = acc.at(-1);
    if (prev && iv.startMinute <= prev.endMinute) {
      prev.endMinute = Math.max(prev.endMinute, iv.endMinute);
      for (const id of iv.ids) prev.ids.add(id);
    } else {
      acc.push({ startMinute: iv.startMinute, endMinute: iv.endMinute, ids: new Set(iv.ids) });
    }
  }

  return acc.map((iv) => ({
    startMinute: iv.startMinute, endMinute: iv.endMinute,
    startIso: epochMinutesToIso(iv.startMinute), endIso: epochMinutesToIso(iv.endMinute),
    sourceBlockIds: [...iv.ids].sort((a, b) => a - b),
  }));
}

/**
 * Deterministically expands weekly fixed blocks and exceptions across a rolling UTC horizon
 * (default 72h) into sorted dated occurrences and clipped, merged busy intervals for Layers 1 & 3a.
 */
export function expandFixedBlocks72h(input: ExpandFixedBlocksInput): ExpansionResult {
  const horizonMinutes = input.horizonMinutes ?? ROLLING_HORIZON_MINUTES;
  if (!Number.isSafeInteger(horizonMinutes) || horizonMinutes <= 0) {
    throw new RangeError('Expected positive integer horizonMinutes');
  }
  const windowStartMinute = isoToEpochMinutes(input.nowIso);
  const windowEndMinute = windowStartMinute + horizonMinutes;
  const windowStartIso = epochMinutesToIso(windowStartMinute);
  const windowEndIso = epochMinutesToIso(windowEndMinute);
  const exceptionMap = indexExceptions(input.exceptions);
  const activeBlocks = input.fixedBlocks.filter((b) => b.is_active === 1);
  const scanStart = addLocalDays(localDateOf(windowStartIso, input.timeZone), -1);
  const scanEnd = localDateOf(windowEndIso, input.timeZone);
  const occurrences: ExpandedBlockOccurrence[] = [];

  for (let localDate = scanStart; localDate <= scanEnd; localDate = addLocalDays(localDate, 1)) {
    const dow = localDayOfWeek(localDate);
    for (const block of activeBlocks) {
      if (block.day_of_week !== dow) continue;
      const ex = exceptionMap.get(`${block.id}:${localDate}`);
      if (ex?.action === 'canceled') continue;
      const wasRescheduled = ex?.action === 'rescheduled';
      const startTime = wasRescheduled ? (ex.new_start_time ?? block.start_time) : block.start_time;
      const endTime = wasRescheduled ? (ex.new_end_time ?? block.end_time) : block.end_time;
      const startMinOfDay = parseHHMM(startTime);
      const endMinOfDay = parseHHMM(endTime);
      if (startMinOfDay === endMinOfDay) continue;
      const endLocalDate = endMinOfDay < startMinOfDay ? addLocalDays(localDate, 1) : localDate;
      const startMinute = localDateTimeToEpochMinutes(localDate, startTime, input.timeZone);
      const endMinute = localDateTimeToEpochMinutes(endLocalDate, endTime, input.timeZone);
      if (endMinute <= startMinute || endMinute <= windowStartMinute || startMinute >= windowEndMinute) continue;
      occurrences.push({
        fixedBlockId: block.id, courseId: block.course_id, title: block.title,
        blockType: block.block_type, locationTag: block.location_tag, localDate,
        startMinute, endMinute, wasRescheduled,
        startIso: epochMinutesToIso(startMinute), endIso: epochMinutesToIso(endMinute),
      });
    }
  }

  occurrences.sort(
    (a, b) => a.startMinute - b.startMinute || a.endMinute - b.endMinute || a.fixedBlockId - b.fixedBlockId,
  );
  const merged = mergeBusyIntervals(occurrences.map((occ) => ({
    startMinute: Math.max(occ.startMinute, windowStartMinute),
    endMinute: Math.min(occ.endMinute, windowEndMinute),
    sourceBlockIds: [occ.fixedBlockId],
  })));
  return { windowStartMinute, windowEndMinute, windowStartIso, windowEndIso, occurrences, merged };
}
