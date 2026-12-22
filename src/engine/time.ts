import type { DayOfWeek } from '../db/types';

/** Persisted UTC ISO-8601 timestamp string ending in `Z` (NFR-05). */
export type UtcIso = string;
/** Whole minutes since Unix epoch; keeps gap math separate from datetimes. */
export type EpochMinute = number;
/** Calendar date string in `YYYY-MM-DD` format. */
export type LocalDate = string;
/** 24-hour wall-clock time string in `HH:MM` format (`00:00`..`23:59`). */
export type HHMM = string;

export interface LocalParts {
  date: LocalDate;
  time: HHMM;
  offsetMinutes: number;
}

const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = 86_400_000;
const UTC_ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/;
const HHMM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const LOCAL_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const formatterCache = new Map<string, Intl.DateTimeFormat>();

const pad = (n: number, len = 2): string => String(n).padStart(len, '0');

function getFormatter(timeZone: string): Intl.DateTimeFormat {
  let fmt = formatterCache.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatterCache.set(timeZone, fmt);
  }
  return fmt;
}

function localSnapshot(epochMs: number, timeZone: string): LocalParts {
  if (!Number.isFinite(epochMs)) {
    throw new RangeError('Expected finite epoch milliseconds');
  }
  const wholeSecMs = Math.floor(epochMs / 1000) * 1000;
  const values: Record<string, number> = {};
  for (const part of getFormatter(timeZone).formatToParts(wholeSecMs)) {
    if (part.type !== 'literal') values[part.type] = Number(part.value);
  }
  const year = values.year ?? NaN;
  const month = values.month ?? NaN;
  const day = values.day ?? NaN;
  const hour = values.hour === 24 ? 0 : (values.hour ?? NaN);
  const minute = values.minute ?? NaN;
  const second = values.second ?? NaN;
  const wallMs = Date.UTC(year, month - 1, day, hour, minute, second);
  return {
    date: `${pad(year, 4)}-${pad(month)}-${pad(day)}`,
    time: `${pad(hour)}:${pad(minute)}`,
    offsetMinutes: (wallMs - wholeSecMs) / MS_PER_MINUTE,
  };
}

function parseLocalDate(date: LocalDate): { year: number; month: number; day: number } {
  const m = LOCAL_DATE_RE.exec(date);
  if (!m || m[1] === undefined || m[2] === undefined || m[3] === undefined) {
    throw new RangeError('Expected valid YYYY-MM-DD local date');
  }
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    throw new RangeError('Expected valid YYYY-MM-DD local date');
  }
  return { year, month, day };
}

export function getDeviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

export function nowUtcIso(now: Date = new Date()): UtcIso {
  return now.toISOString();
}

export function isUtcIso(value: string): boolean {
  if (!UTC_ISO_RE.test(value)) return false;
  const normalized = value.includes('.') ? value : `${value.slice(0, -1)}.000Z`;
  const parsed = new Date(normalized);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString() === normalized;
}

/** Converts strict UTC ISO-8601 into epoch minutes so engine math never mixes datetimes and integers. */
export function isoToEpochMinutes(iso: UtcIso): EpochMinute {
  if (!isUtcIso(iso)) throw new RangeError('Expected valid UTC ISO-8601 timestamp');
  return Math.floor(Date.parse(iso) / MS_PER_MINUTE);
}

export function epochMinutesToIso(epochMinute: EpochMinute): UtcIso {
  if (!Number.isSafeInteger(epochMinute)) throw new RangeError('Expected finite integer epoch minute');
  const date = new Date(epochMinute * MS_PER_MINUTE);
  if (Number.isNaN(date.getTime())) throw new RangeError('Epoch minute out of Date range');
  return date.toISOString();
}

export function parseHHMM(hhmm: HHMM): number {
  const m = HHMM_RE.exec(hhmm);
  if (!m || m[1] === undefined || m[2] === undefined) throw new RangeError('Expected HH:MM in 00:00..23:59');
  return Number(m[1]) * 60 + Number(m[2]);
}

export function formatHHMM(minutes: number): HHMM {
  if (!Number.isInteger(minutes) || minutes < 0 || minutes > 1439) {
    throw new RangeError('Expected integer minutes in 0..1439');
  }
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

/** Formats a canonical `HH:MM` wall-clock string into 12-hour AM/PM format (e.g. `14:00` -> `2:00 PM`). */
export function formatTime12h(hhmm: string): string {
  const m = HHMM_RE.exec(hhmm.trim());
  if (!m || m[1] === undefined || m[2] === undefined) return hhmm;
  const hour24 = Number(m[1]);
  const minute = m[2];
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${minute} ${period}`;
}

/** Formats a canonical `HH:MM` start/end range in 12-hour AM/PM format (e.g. `2:00 PM–3:30 PM`). */
export function formatTimeRange12h(startHHMM: string, endHHMM: string, separator = '–'): string {
  return `${formatTime12h(startHHMM)}${separator}${formatTime12h(endHHMM)}`;
}

export function isLocalDate(value: string): boolean {
  try {
    parseLocalDate(value);
    return true;
  } catch {
    return false;
  }
}

export function addLocalDays(date: LocalDate, days: number): LocalDate {
  if (!Number.isInteger(days)) throw new RangeError('Expected integer day delta');
  const { year, month, day } = parseLocalDate(date);
  const d = new Date(Date.UTC(year, month - 1, day + days));
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** Returns Raquo schema day_of_week (0=Mon..6=Sun). */
export function localDayOfWeek(date: LocalDate): DayOfWeek {
  const { year, month, day } = parseLocalDate(date);
  return ((new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7) as DayOfWeek;
}

export function getTimeZoneOffsetMinutes(epochMs: number, timeZone: string): number {
  return localSnapshot(epochMs, timeZone).offsetMinutes;
}

export function toLocalParts(iso: UtcIso, timeZone: string): LocalParts {
  if (!isUtcIso(iso)) throw new RangeError('Expected valid UTC ISO-8601 timestamp');
  return localSnapshot(Date.parse(iso), timeZone);
}

export function localDateOf(iso: UtcIso, timeZone: string): LocalDate {
  return toLocalParts(iso, timeZone).date;
}

/**
 * Resolves local wall date + HH:MM to UTC epoch minutes (Temporal-compatible DST policy):
 * fall-back overlaps pick the earlier instant; spring-forward gaps shift forward by the gap length.
 */
export function localDateTimeToEpochMinutes(
  date: LocalDate,
  hhmm: HHMM,
  timeZone: string,
): EpochMinute {
  const { year, month, day } = parseLocalDate(date);
  const wall = Date.UTC(year, month - 1, day) + parseHHMM(hhmm) * MS_PER_MINUTE;
  const oB = getTimeZoneOffsetMinutes(wall - MS_PER_DAY, timeZone);
  const oA = getTimeZoneOffsetMinutes(wall + MS_PER_DAY, timeZone);
  const c1 = wall - oB * MS_PER_MINUTE;
  const c2 = wall - oA * MS_PER_MINUTE;
  const v1 = getTimeZoneOffsetMinutes(c1, timeZone) === oB;
  const v2 = getTimeZoneOffsetMinutes(c2, timeZone) === oA;
  const resolvedMs = v1 && v2 ? Math.min(c1, c2) : v2 && !v1 ? c2 : c1;
  return Math.floor(resolvedMs / MS_PER_MINUTE);
}

export function startOfLocalDayEpochMinutes(date: LocalDate, timeZone: string): EpochMinute {
  return localDateTimeToEpochMinutes(date, '00:00', timeZone);
}

export function localDayLengthMinutes(date: LocalDate, timeZone: string): number {
  return (
    startOfLocalDayEpochMinutes(addLocalDays(date, 1), timeZone)
    - startOfLocalDayEpochMinutes(date, timeZone)
  );
}
