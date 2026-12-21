import { parseHHMM, type HHMM } from './time';

export const MIN_WAKE_WINDOW_MINUTES = 15;
export const MAX_WAKE_WINDOW_MINUTES = 120;
export const MIN_COMMUTE_MINUTES = 0;
export const MAX_COMMUTE_MINUTES = 180;
export const SHORT_SLEEP_THRESHOLD_MINUTES = 360;

export interface SleepAnchorDraft {
  target_bedtime: HHMM;
  anchor_wake_earliest: HHMM;
  anchor_wake_latest: HHMM;
  default_commute_mins: number;
}

export interface SleepAnchorValidationErrors {
  target_bedtime?: string;
  anchor_wake_earliest?: string;
  anchor_wake_latest?: string;
  wake_window?: string;
  default_commute_mins?: string;
}

export interface SleepOpportunitySummary {
  minutes: number;
  isShort: boolean;
  label: string;
  note: string | null;
}

export const DEFAULT_SLEEP_ANCHORS: Readonly<SleepAnchorDraft> = {
  target_bedtime: '23:30',
  anchor_wake_earliest: '07:00',
  anchor_wake_latest: '07:45',
  default_commute_mins: 25,
};

function tryParseHHMM(value: string): number | null {
  try {
    return parseHHMM(value);
  } catch {
    return null;
  }
}

export function computeWakeWindowMinutes(earliest: HHMM, latest: HHMM): number {
  return parseHHMM(latest) - parseHHMM(earliest);
}

/** Computes overnight duration from target bedtime to earliest wake (handles post-midnight bedtimes). */
export function computeSleepOpportunityMinutes(targetBedtime: HHMM, earliestWake: HHMM): number {
  return (parseHHMM(earliestWake) - parseHHMM(targetBedtime) + 1440) % 1440;
}

export function formatSleepDuration(minutes: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(minutes) ? minutes : 0));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return h === 0 ? `${m}m` : m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function evaluateSleepOpportunity(targetBedtime: HHMM, earliestWake: HHMM): SleepOpportunitySummary {
  const minutes = computeSleepOpportunityMinutes(targetBedtime, earliestWake);
  const isShort = minutes < SHORT_SLEEP_THRESHOLD_MINUTES;
  const label = formatSleepDuration(minutes);
  const note = isShort
    ? `That leaves about ${label} between bedtime and earliest wake. You can still save these anchors and adjust anytime.`
    : null;
  return { minutes, isShort, label, note };
}

export function validateSleepAnchors(draft: SleepAnchorDraft): SleepAnchorValidationErrors {
  const errors: SleepAnchorValidationErrors = {};
  const bedMin = tryParseHHMM(draft.target_bedtime);
  const earliestMin = tryParseHHMM(draft.anchor_wake_earliest);
  const latestMin = tryParseHHMM(draft.anchor_wake_latest);

  if (bedMin === null) errors.target_bedtime = 'Enter bedtime as HH:MM (00:00-23:59)';
  if (earliestMin === null) errors.anchor_wake_earliest = 'Enter earliest wake as HH:MM (00:00-23:59)';
  if (latestMin === null) errors.anchor_wake_latest = 'Enter latest wake as HH:MM (00:00-23:59)';

  if (earliestMin !== null && latestMin !== null) {
    const width = latestMin - earliestMin;
    if (width < MIN_WAKE_WINDOW_MINUTES) {
      errors.wake_window = 'Latest wake time must be at least 15 minutes after earliest wake time';
    } else if (width > MAX_WAKE_WINDOW_MINUTES) {
      errors.wake_window = 'Wake window must be between 15 and 120 minutes';
    }
  }

  const commute = draft.default_commute_mins;
  if (!Number.isInteger(commute) || commute < MIN_COMMUTE_MINUTES || commute > MAX_COMMUTE_MINUTES) {
    errors.default_commute_mins = 'Commute buffer must be between 0 and 180 minutes';
  }
  return errors;
}
