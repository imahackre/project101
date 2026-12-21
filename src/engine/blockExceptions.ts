import type { BlockException, BlockType, FixedBlock } from '../db/types';
import { expandFixedBlocks72h } from './expander';
import {
  formatHHMM, isoToEpochMinutes, localDateOf, parseHHMM, toLocalParts,
  type EpochMinute, type HHMM, type LocalDate, type UtcIso,
} from './time';

export const DELAY_PRESET_MINUTES = [30, 60] as const;
export const MAX_DELAY_MINUTES = 360;
const MINUTES_PER_DAY = 1440;

export interface ShiftedBlockTimes { startTime: HHMM; endTime: HHMM }
export interface ActiveClassPill {
  fixedBlockId: number; title: string; blockType: BlockType; exceptionDate: LocalDate;
  startTime: HHMM; endTime: HHMM; startMinute: EpochMinute; endMinute: EpochMinute;
  status: 'current' | 'upcoming'; wasRescheduled: boolean;
}
export interface SelectActiveClassPillInput {
  nowIso: UtcIso; timeZone: string; fixedBlocks: readonly FixedBlock[]; exceptions: readonly BlockException[];
}

export function canShiftBlockTime(startTime: HHMM, delayMinutes: number): boolean {
  const startMin = parseHHMM(startTime);
  if (!Number.isInteger(delayMinutes) || delayMinutes < 1 || delayMinutes > MAX_DELAY_MINUTES) return false;
  return startMin + delayMinutes < MINUTES_PER_DAY;
}

/** Shifts a block forward by `delayMinutes`, allowing end time to cross midnight while keeping start on `exception_date`. */
export function shiftBlockTimes(startTime: HHMM, endTime: HHMM, delayMinutes: number): ShiftedBlockTimes {
  if (!Number.isInteger(delayMinutes) || delayMinutes < 1 || delayMinutes > MAX_DELAY_MINUTES) {
    throw new RangeError('Delay must be between 1 and 360 minutes');
  }
  const startMin = parseHHMM(startTime);
  const endMin = parseHHMM(endTime);
  const duration = endMin > startMin ? endMin - startMin : (MINUTES_PER_DAY - startMin) + endMin;
  if (duration <= 0 || duration >= MINUTES_PER_DAY) {
    throw new RangeError('Block duration must be between 1 and 1439 minutes');
  }
  const newStartMin = startMin + delayMinutes;
  if (newStartMin >= MINUTES_PER_DAY) {
    throw new RangeError('Moved start time cannot cross midnight');
  }
  const newEndMin = (newStartMin + duration) % MINUTES_PER_DAY;
  return { startTime: formatHHMM(newStartMin), endTime: formatHHMM(newEndMin) };
}

/** Selects the current or next non-canceled fixed block occurrence for today's local date. */
export function selectCurrentOrUpcomingBlock(input: SelectActiveClassPillInput): ActiveClassPill | null {
  const nowMinute = isoToEpochMinutes(input.nowIso);
  const todayDate = localDateOf(input.nowIso, input.timeZone);
  const expanded = expandFixedBlocks72h({
    nowIso: input.nowIso, timeZone: input.timeZone,
    fixedBlocks: input.fixedBlocks, exceptions: input.exceptions, horizonMinutes: MINUTES_PER_DAY,
  });
  const occ = expanded.occurrences.find((o) => o.localDate === todayDate && o.endMinute > nowMinute);
  if (!occ) return null;
  return {
    fixedBlockId: occ.fixedBlockId, title: occ.title, blockType: occ.blockType, exceptionDate: occ.localDate,
    startTime: toLocalParts(occ.startIso, input.timeZone).time,
    endTime: toLocalParts(occ.endIso, input.timeZone).time,
    startMinute: occ.startMinute, endMinute: occ.endMinute,
    status: occ.startMinute <= nowMinute ? 'current' : 'upcoming', wasRescheduled: occ.wasRescheduled,
  };
}
