import type { BlockException, BlockType, FixedBlock, LocationTag } from '../db/types';
import {
  expandFixedBlocks72h, mergeBusyIntervals,
  type BusyInterval, type ExpandedBlockOccurrence,
} from './expander';
import { MIN_USABLE_GAP_MINUTES } from './gapSmoke';
import {
  addLocalDays, epochMinutesToIso, formatTime12h, isoToEpochMinutes, localDateTimeToEpochMinutes,
  parseHHMM, toLocalParts, type EpochMinute, type HHMM, type UtcIso,
} from './time';

const EARLY_MORNING_CUTOFF_MINUTES = 360;

export interface FreeGap {
  startMinute: EpochMinute; endMinute: EpochMinute; durationMinutes: number;
  startIso: UtcIso; endIso: UtcIso;
}
export interface TodayFreeGapsResult {
  nowMinute: EpochMinute; bedtimeCutoffMinute: EpochMinute;
  occurrences: ExpandedBlockOccurrence[];
  busy: BusyInterval[]; gaps: FreeGap[]; totalFreeMinutes: number;
}
export interface ComputeTodayFreeGapsInput {
  nowIso: UtcIso; timeZone: string; targetBedtime: HHMM; anchorWakeEarliest?: HHMM;
  fixedBlocks: readonly FixedBlock[]; exceptions: readonly BlockException[];
}

export interface TodayFreeWindowItem {
  kind: 'free';
  key: string;
  isCurrent: boolean;
  label: string;
  contextLabel: string;
  startMinute: EpochMinute;
  endMinute: EpochMinute;
  startIso: UtcIso;
  endIso: UtcIso;
  durationMinutes: number;
}

export interface TodayBusyWindowItem {
  kind: 'busy';
  key: string;
  isCurrent: boolean;
  title: string;
  blockType: BlockType;
  blockTypeLabel: string;
  locationLabel: string;
  startMinute: EpochMinute;
  endMinute: EpochMinute;
  startIso: UtcIso;
  endIso: UtcIso;
  durationMinutes: number;
  remainingMinutes: number;
}

export type TodayWindowTimelineItem = TodayFreeWindowItem | TodayBusyWindowItem;

function formatOccurrenceTypeLabel(blockType: BlockType, title: string): string {
  if (blockType === 'class') {
    if (/\b(laboratory|lab)\b/i.test(title)) return 'Lab';
    if (/\b(lecture|lec)\b/i.test(title)) return 'Lecture';
    return 'Class';
  }
  if (blockType === 'org') return 'Org';
  return blockType.charAt(0).toUpperCase() + blockType.slice(1);
}

function formatOccurrenceLocation(locationTag: LocationTag): string {
  if (locationTag === 'campus') return 'Campus';
  if (locationTag === 'home') return 'Home';
  return 'Other';
}

/**
 * Resolves tonight's bedtime cutoff in UTC epoch minutes.
 * Handles both post-midnight bedtimes (< wakeThreshold) and overnight hours past a
 * pre-midnight bedtime (staying past yesterday's bedtime until `anchorWakeEarliest` / 06:00).
 */
export function resolveBedtimeCutoffMinute(
  nowIso: UtcIso,
  targetBedtime: HHMM,
  timeZone: string,
  anchorWakeEarliest?: HHMM,
): EpochMinute {
  const local = toLocalParts(nowIso, timeZone);
  const wakeThreshold = anchorWakeEarliest !== undefined
    ? parseHHMM(anchorWakeEarliest)
    : EARLY_MORNING_CUTOFF_MINUTES;
  const localMin = parseHHMM(local.time);
  const bedMin = parseHHMM(targetBedtime);

  let cutoffDate = local.date;
  if (bedMin < wakeThreshold && localMin >= wakeThreshold) {
    cutoffDate = addLocalDays(local.date, 1);
  } else if (bedMin >= wakeThreshold && localMin < wakeThreshold) {
    cutoffDate = addLocalDays(local.date, -1);
  }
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
  const bedtimeCutoffMinute = resolveBedtimeCutoffMinute(
    input.nowIso, input.targetBedtime, input.timeZone, input.anchorWakeEarliest,
  );
  if (bedtimeCutoffMinute <= nowMinute) {
    return { nowMinute, bedtimeCutoffMinute, occurrences: [], busy: [], gaps: [], totalFreeMinutes: 0 };
  }
  const expanded = expandFixedBlocks72h({
    nowIso: input.nowIso, timeZone: input.timeZone,
    fixedBlocks: input.fixedBlocks, exceptions: input.exceptions,
    horizonMinutes: bedtimeCutoffMinute - nowMinute,
  });
  const gaps = computeFreeGapsInWindow(nowMinute, bedtimeCutoffMinute, expanded.merged);
  return {
    nowMinute, bedtimeCutoffMinute, occurrences: expanded.occurrences, busy: expanded.merged, gaps,
    totalFreeMinutes: gaps.reduce((sum, gap) => sum + gap.durationMinutes, 0),
  };
}

/**
 * Builds a chronological, plain-English timeline of today's remaining free windows
 * interleaved with today's scheduled blocks so every listed time range is clear at a glance.
 */
export function buildTodayWindowTimeline(
  today: TodayFreeGapsResult,
  targetBedtime: HHMM,
): TodayWindowTimelineItem[] {
  const bedtimeFormatted = formatTime12h(targetBedtime);
  const items: TodayWindowTimelineItem[] = [];

  for (const occ of today.occurrences) {
    const isCurrent = occ.startMinute <= today.nowMinute && occ.endMinute > today.nowMinute;
    items.push({
      kind: 'busy',
      key: `busy-${occ.fixedBlockId}-${occ.startMinute}`,
      isCurrent,
      title: occ.title,
      blockType: occ.blockType,
      blockTypeLabel: formatOccurrenceTypeLabel(occ.blockType, occ.title),
      locationLabel: formatOccurrenceLocation(occ.locationTag),
      startMinute: occ.startMinute,
      endMinute: occ.endMinute,
      startIso: occ.startIso,
      endIso: occ.endIso,
      durationMinutes: Math.max(1, occ.endMinute - occ.startMinute),
      remainingMinutes: Math.max(1, occ.endMinute - Math.max(occ.startMinute, today.nowMinute)),
    });
  }

  for (const gap of today.gaps) {
    const isCurrent = gap.startMinute <= today.nowMinute && gap.endMinute > today.nowMinute;
    let prevOcc: ExpandedBlockOccurrence | undefined;
    for (const occ of today.occurrences) {
      if (occ.endMinute <= gap.startMinute && gap.startMinute - occ.endMinute < MIN_USABLE_GAP_MINUTES) {
        if (!prevOcc || occ.endMinute >= prevOcc.endMinute) prevOcc = occ;
      }
    }
    let nextOcc: ExpandedBlockOccurrence | undefined;
    for (const occ of today.occurrences) {
      if (occ.startMinute >= gap.endMinute && occ.startMinute - gap.endMinute < MIN_USABLE_GAP_MINUTES) {
        if (!nextOcc || occ.startMinute < nextOcc.startMinute) nextOcc = occ;
      }
    }
    const hitsBedtime = !nextOcc && gap.endMinute >= today.bedtimeCutoffMinute - (MIN_USABLE_GAP_MINUTES - 1);

    let contextLabel = 'Open free time';
    if (isCurrent && nextOcc) {
      contextLabel = `Before ${nextOcc.title}`;
    } else if (isCurrent && hitsBedtime) {
      contextLabel = `Clear until ${bedtimeFormatted} bedtime`;
    } else if (prevOcc && nextOcc) {
      contextLabel = `After ${prevOcc.title} · before ${nextOcc.title}`;
    } else if (prevOcc && hitsBedtime) {
      contextLabel = `After ${prevOcc.title} · until bedtime`;
    } else if (prevOcc) {
      contextLabel = `After ${prevOcc.title}`;
    } else if (nextOcc) {
      contextLabel = `Before ${nextOcc.title}`;
    } else if (hitsBedtime) {
      contextLabel = `Until ${bedtimeFormatted} bedtime`;
    }

    items.push({
      kind: 'free',
      key: `free-${gap.startMinute}-${gap.endMinute}`,
      isCurrent,
      label: isCurrent ? 'Free now' : 'Free window',
      contextLabel,
      startMinute: gap.startMinute,
      endMinute: gap.endMinute,
      startIso: gap.startIso,
      endIso: gap.endIso,
      durationMinutes: gap.durationMinutes,
    });
  }

  const hasCurrentItem = items.some((item) => item.isCurrent);
  if (!hasCurrentItem && today.nowMinute < today.bedtimeCutoffMinute) {
    const nextOcc = today.occurrences.find((occ) => occ.startMinute > today.nowMinute);
    const endMinute = nextOcc
      ? Math.min(nextOcc.startMinute, today.bedtimeCutoffMinute)
      : today.bedtimeCutoffMinute;
    const durationMinutes = endMinute - today.nowMinute;
    if (durationMinutes > 0) {
      items.push({
        kind: 'free',
        key: `free-now-${today.nowMinute}-${endMinute}`,
        isCurrent: true,
        label: 'Free now',
        contextLabel: nextOcc
          ? `Short break before ${nextOcc.title}`
          : `Until ${bedtimeFormatted} bedtime`,
        startMinute: today.nowMinute,
        endMinute,
        startIso: epochMinutesToIso(today.nowMinute),
        endIso: epochMinutesToIso(endMinute),
        durationMinutes,
      });
    }
  }

  items.sort((a, b) => {
    const aOrder = a.isCurrent ? today.nowMinute - 1 : a.startMinute;
    const bOrder = b.isCurrent ? today.nowMinute - 1 : b.startMinute;
    if (aOrder !== bOrder) return aOrder - bOrder;
    if (a.startMinute !== b.startMinute) return a.startMinute - b.startMinute;
    return a.kind === 'busy' ? -1 : 1;
  });

  return items;
}
