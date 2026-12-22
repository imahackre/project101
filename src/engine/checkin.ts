import type { BlockException, ContextTag, FixedBlock, Task } from '../db/types';
import { expandFixedBlocks72h } from './expander';
import { resolveBedtimeCutoffMinute } from './gaps';
import { MIN_USABLE_GAP_MINUTES } from './gapSmoke';
import { isoToEpochMinutes, type HHMM, type UtcIso } from './time';
import { isContextCompatible } from './triage';

export const NO_USABLE_GAP_LABEL = 'No usable gap';

export type GapBadgeReason = 'before_block' | 'until_bedtime' | 'in_block' | 'past_bedtime' | 'manual';

export interface GapBadgeState {
  availableMinutes: number;
  effectiveMinutes: number;
  isUsable: boolean;
  isManualOverride: boolean;
  label: string;
  nextBlockTitle: string | null;
  reason: GapBadgeReason;
}

export interface ComputeGapBadgeInput {
  nowIso: UtcIso;
  timeZone: string;
  targetBedtime: HHMM;
  anchorWakeEarliest?: HHMM;
  fixedBlocks: readonly FixedBlock[];
  exceptions: readonly BlockException[];
  manualOverrideMinutes?: number | null;
}

interface AutoGapState {
  availableMinutes: number;
  isUsable: boolean;
  label: string;
  nextBlockTitle: string | null;
  reason: Exclude<GapBadgeReason, 'manual'>;
}

function computeAutoGap(input: ComputeGapBadgeInput, nowMinute: number): AutoGapState {
  const bedtimeCutoffMinute = resolveBedtimeCutoffMinute(
    input.nowIso, input.targetBedtime, input.timeZone, input.anchorWakeEarliest,
  );
  if (bedtimeCutoffMinute <= nowMinute) {
    return { availableMinutes: 0, isUsable: false, label: NO_USABLE_GAP_LABEL, nextBlockTitle: null, reason: 'past_bedtime' };
  }
  const expanded = expandFixedBlocks72h({
    nowIso: input.nowIso, timeZone: input.timeZone,
    fixedBlocks: input.fixedBlocks, exceptions: input.exceptions,
    horizonMinutes: bedtimeCutoffMinute - nowMinute,
  });
  const activeBlock = expanded.occurrences.find((o) => o.startMinute <= nowMinute && o.endMinute > nowMinute);
  if (activeBlock) {
    return { availableMinutes: 0, isUsable: false, label: NO_USABLE_GAP_LABEL, nextBlockTitle: activeBlock.title, reason: 'in_block' };
  }
  const nextBlock = expanded.occurrences.find((o) => o.startMinute > nowMinute && o.startMinute < bedtimeCutoffMinute);
  if (nextBlock) {
    const mins = nextBlock.startMinute - nowMinute;
    const isUsable = mins >= MIN_USABLE_GAP_MINUTES;
    return {
      availableMinutes: mins, isUsable,
      label: isUsable ? `${mins}m free until ${nextBlock.title}` : NO_USABLE_GAP_LABEL,
      nextBlockTitle: nextBlock.title, reason: 'before_block',
    };
  }
  const minsUntilBedtime = bedtimeCutoffMinute - nowMinute;
  const isUsable = minsUntilBedtime >= MIN_USABLE_GAP_MINUTES;
  return {
    availableMinutes: minsUntilBedtime, isUsable,
    label: isUsable ? `${minsUntilBedtime}m free until bedtime` : NO_USABLE_GAP_LABEL,
    nextBlockTitle: null, reason: 'until_bedtime',
  };
}

/** Computes the Now screen top-strip gap badge with optional session manual override (US-06). */
export function computeCurrentGapBadge(input: ComputeGapBadgeInput): GapBadgeState {
  const nowMinute = isoToEpochMinutes(input.nowIso);
  const override = input.manualOverrideMinutes;
  if (override !== undefined && override !== null) {
    if (!Number.isInteger(override) || override < 1 || override > 600) {
      throw new RangeError('Override minutes must be between 1 and 600');
    }
    const auto = computeAutoGap(input, nowMinute);
    const isUsable = override >= MIN_USABLE_GAP_MINUTES;
    return {
      availableMinutes: auto.availableMinutes, effectiveMinutes: override, isUsable,
      isManualOverride: true,
      label: isUsable ? `${override}m free (manual)` : NO_USABLE_GAP_LABEL,
      nextBlockTitle: auto.nextBlockTitle, reason: 'manual',
    };
  }
  const auto = computeAutoGap(input, nowMinute);
  return { ...auto, effectiveMinutes: auto.availableMinutes, isManualOverride: false };
}

/** Hard-filters tasks by context compatibility and restricts suggestions to <= 10m when no usable gap exists. */
export function filterTasksForCheckIn(
  tasks: readonly Task[],
  options: { contextTag: ContextTag; isUsableGap: boolean },
): Task[] {
  return tasks.filter((t) => {
    if (!isContextCompatible(t.context_tag, options.contextTag)) return false;
    return options.isUsableGap || t.remaining_minutes <= MIN_USABLE_GAP_MINUTES;
  });
}
