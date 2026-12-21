import { isLocalDate, isUtcIso, nowUtcIso } from '../engine/time';
import { createDefaultUserSettings, SCHEMA_VERSION, type RaquoDatabase } from './database';
import {
  TABLE_NAMES, type BinaryFlag, type BlockException, type BlockExceptionAction, type BlockType,
  type BlockerReason, type ContextTag, type Course, type DayOfWeek, type EnergyLevel,
  type FixedBlock, type Goal, type GoalType, type LocationTag, type NightlyReflection,
  type PriorityWeight, type TableName, type Task, type TaskDomain, type TaskEvent,
  type TaskEventAction, type TaskEventCategory, type TaskStatus, type TriageSession, type UserSettings,
} from './types';

export const MAX_BACKUP_BYTES = 5 * 1024 * 1024;
export const INVALID_BACKUP_ERROR = 'Invalid backup file; no data was changed';
export const OVERSIZED_BACKUP_ERROR = 'Backup file exceeds 5 MB limit; no data was changed';
export const UNSUPPORTED_SCHEMA_ERROR = 'Unsupported backup schema version; no data was changed';

export interface RaquoBackupTables {
  user_settings: UserSettings[]; courses: Course[]; fixed_blocks: FixedBlock[];
  block_exceptions: BlockException[]; goals: Goal[]; tasks: Task[];
  triage_sessions: TriageSession[]; task_events: TaskEvent[]; nightly_reflections: NightlyReflection[];
}
export interface RaquoBackupPayload { app: 'Raquo'; schemaVersion: number; exportedAt: string; tables: RaquoBackupTables }
export type BackupTableCounts = Record<TableName, number>;
export interface BackupPreview {
  payload: RaquoBackupPayload; counts: BackupTableCounts; totalRecords: number; strippedFieldCount: number;
}
export type ParseBackupResult = { ok: true; preview: BackupPreview } | { ok: false; error: string };
export interface ExportBackupResult {
  payload: RaquoBackupPayload; json: string; filename: string; counts: BackupTableCounts; totalRecords: number;
}

const HHMM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const S = {
  block: new Set<BlockType>(['class', 'workout', 'org', 'personal']),
  loc: new Set<LocationTag>(['campus', 'home', 'other']),
  ex: new Set<BlockExceptionAction>(['canceled', 'rescheduled']),
  goal: new Set<GoalType>(['exam', 'project']),
  domain: new Set<TaskDomain>(['study', 'errand']),
  energy: new Set<EnergyLevel>(['low', 'medium', 'high']),
  ctx: new Set<ContextTag>(['any', 'phone', 'laptop', 'campus', 'home']),
  prio: new Set<PriorityWeight>(['low', 'medium', 'high']),
  status: new Set<TaskStatus>(['open', 'done', 'archived']),
  evCat: new Set<TaskEventCategory>(['task', 'break', 'movement']),
  evAct: new Set<TaskEventAction>(['started', 'partial', 'completed', 'snoozed', 'rolled_over', 'shrunk', 'override']),
  blocker: new Set<BlockerReason>(['on_track', 'underestimated_time', 'low_energy', 'surprise_workload']),
};
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isPos = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1;
const isNonNeg = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;
const isNullPos = (v: unknown): v is number | null => v === null || isPos(v);
const isFlag = (v: unknown): v is BinaryFlag => v === 0 || v === 1;
const isStr = (v: unknown, min: number, max: number): v is string => typeof v === 'string' && v.length >= min && v.length <= max;
const isNullStr = (v: unknown, max: number): v is string | null => v === null || isStr(v, 0, max);
const isHHMM = (v: unknown): v is string => typeof v === 'string' && HHMM_RE.test(v);
const isNullHHMM = (v: unknown): v is string | null => v === null || isHHMM(v);
const isIso = (v: unknown): v is string => typeof v === 'string' && isUtcIso(v);
const isNullIso = (v: unknown): v is string | null => v === null || isIso(v);
const isDate = (v: unknown): v is string => typeof v === 'string' && isLocalDate(v);
const isNullDate = (v: unknown): v is string | null => v === null || isDate(v);
const inSet = <T extends string>(v: unknown, s: ReadonlySet<T>): v is T => typeof v === 'string' && s.has(v as T);

const ROW_PARSERS: Record<TableName, (r: Record<string, unknown>) => object | null> = {
  user_settings: (r): UserSettings | null => (
    r.id === 1 && isHHMM(r.target_bedtime) && isHHMM(r.anchor_wake_earliest) && isHHMM(r.anchor_wake_latest)
    && isNonNeg(r.default_commute_mins) && r.default_commute_mins <= 240 && isFlag(r.onboarding_completed) && isIso(r.updated_at)
      ? { id: 1, target_bedtime: r.target_bedtime, anchor_wake_earliest: r.anchor_wake_earliest, anchor_wake_latest: r.anchor_wake_latest, default_commute_mins: r.default_commute_mins, onboarding_completed: r.onboarding_completed, updated_at: r.updated_at }
      : null
  ),
  courses: (r): Course | null => (
    isPos(r.id) && isStr(r.code, 1, 40) && isStr(r.name, 1, 120) && typeof r.color_hex === 'string' && HEX_RE.test(r.color_hex)
    && typeof r.ema_time_multiplier === 'number' && Number.isFinite(r.ema_time_multiplier) && r.ema_time_multiplier > 0 && isIso(r.created_at)
      ? { id: r.id, code: r.code, name: r.name, color_hex: r.color_hex, ema_time_multiplier: r.ema_time_multiplier, created_at: r.created_at }
      : null
  ),
  fixed_blocks: (r): FixedBlock | null => (
    isPos(r.id) && isNullPos(r.course_id) && isStr(r.title, 1, 120) && inSet(r.block_type, S.block)
    && isNonNeg(r.day_of_week) && r.day_of_week <= 6 && isHHMM(r.start_time) && isHHMM(r.end_time)
    && inSet(r.location_tag, S.loc) && isFlag(r.is_active)
      ? { id: r.id, course_id: r.course_id, title: r.title, block_type: r.block_type, day_of_week: r.day_of_week as DayOfWeek, start_time: r.start_time, end_time: r.end_time, location_tag: r.location_tag, is_active: r.is_active }
      : null
  ),
  block_exceptions: (r): BlockException | null => (
    isPos(r.id) && isPos(r.fixed_block_id) && isDate(r.exception_date) && inSet(r.action, S.ex)
    && isNullHHMM(r.new_start_time) && isNullHHMM(r.new_end_time) && isIso(r.created_at)
      ? { id: r.id, fixed_block_id: r.fixed_block_id, exception_date: r.exception_date, action: r.action, new_start_time: r.new_start_time, new_end_time: r.new_end_time, created_at: r.created_at }
      : null
  ),
  goals: (r): Goal | null => (
    isPos(r.id) && isNullPos(r.course_id) && isStr(r.title, 1, 120) && inSet(r.goal_type, S.goal)
    && isIso(r.due_at) && isPos(r.total_est_minutes) && isPos(r.total_sessions) && isIso(r.created_at)
      ? { id: r.id, course_id: r.course_id, title: r.title, goal_type: r.goal_type, due_at: r.due_at, total_est_minutes: r.total_est_minutes, total_sessions: r.total_sessions, created_at: r.created_at }
      : null
  ),
  tasks: (r): Task | null => (
    isPos(r.id) && isNullPos(r.parent_goal_id) && isNullPos(r.session_index) && isNullPos(r.course_id)
    && inSet(r.domain, S.domain) && isStr(r.title, 1, 200) && isNullStr(r.first_tiny_step, 200)
    && isNullIso(r.due_at) && isNullDate(r.target_date) && isNonNeg(r.est_minutes) && isNonNeg(r.remaining_minutes)
    && isNonNeg(r.actual_minutes) && inSet(r.energy_level, S.energy) && inSet(r.context_tag, S.ctx)
    && inSet(r.priority_weight, S.prio) && isFlag(r.is_heavy) && inSet(r.status, S.status)
    && isNullIso(r.snoozed_until) && isIso(r.created_at) && isNullIso(r.completed_at)
      ? { id: r.id, parent_goal_id: r.parent_goal_id, session_index: r.session_index, course_id: r.course_id, domain: r.domain, title: r.title, first_tiny_step: r.first_tiny_step, due_at: r.due_at, target_date: r.target_date, est_minutes: r.est_minutes, remaining_minutes: r.remaining_minutes, actual_minutes: r.actual_minutes, energy_level: r.energy_level, context_tag: r.context_tag, priority_weight: r.priority_weight, is_heavy: r.is_heavy, status: r.status, snoozed_until: r.snoozed_until, created_at: r.created_at, completed_at: r.completed_at }
      : null
  ),
  triage_sessions: (r): TriageSession | null => (
    isPos(r.id) && inSet(r.energy_level, S.energy) && isNonNeg(r.available_minutes) && inSet(r.context_tag, S.ctx) && isIso(r.created_at)
      ? { id: r.id, energy_level: r.energy_level, available_minutes: r.available_minutes, context_tag: r.context_tag, created_at: r.created_at }
      : null
  ),
  task_events: (r): TaskEvent | null => (
    isPos(r.id) && isNullPos(r.session_id) && isNullPos(r.task_id) && inSet(r.event_category, S.evCat)
    && inSet(r.action, S.evAct) && isNonNeg(r.minutes_logged) && isIso(r.created_at)
      ? { id: r.id, session_id: r.session_id, task_id: r.task_id, event_category: r.event_category, action: r.action, minutes_logged: r.minutes_logged, created_at: r.created_at }
      : null
  ),
  nightly_reflections: (r): NightlyReflection | null => (
    isPos(r.id) && isDate(r.reflection_date) && inSet(r.blocker_reason, S.blocker)
    && isNonNeg(r.tasks_completed) && isNonNeg(r.focus_minutes) && isIso(r.created_at)
      ? { id: r.id, reflection_date: r.reflection_date, blocker_reason: r.blocker_reason, tasks_completed: r.tasks_completed, focus_minutes: r.focus_minutes, created_at: r.created_at }
      : null
  ),
};

function buildCounts(tables: RaquoBackupTables): { counts: BackupTableCounts; totalRecords: number } {
  const counts = {} as BackupTableCounts;
  let totalRecords = 0;
  for (const name of TABLE_NAMES) { counts[name] = tables[name].length; totalRecords += tables[name].length; }
  return { counts, totalRecords };
}

export function formatBackupFilename(exportedAt = nowUtcIso()): string {
  return `raquo-backup-${/^\d{4}-\d{2}-\d{2}/.exec(exportedAt)?.[0] ?? 'export'}.json`;
}

export async function exportBackupJson(db: RaquoDatabase, exportedAt = nowUtcIso()): Promise<ExportBackupResult> {
  if (!isUtcIso(exportedAt)) throw new RangeError('Expected valid UTC ISO-8601 timestamp');
  const tables = await db.transaction('r', db.tables, async () => {
    const out = {} as Record<TableName, unknown[]>;
    for (const name of TABLE_NAMES) out[name] = await db.table(name).toArray();
    return out as unknown as RaquoBackupTables;
  });
  const payload: RaquoBackupPayload = { app: 'Raquo', schemaVersion: SCHEMA_VERSION, exportedAt, tables };
  const { counts, totalRecords } = buildCounts(tables);
  return { payload, json: JSON.stringify(payload, null, 2), filename: formatBackupFilename(exportedAt), counts, totalRecords };
}

/** Validates <= 5 MB backup JSON, strips unknown/__proto__ fields, and returns record-count preview (SEC-04, TM-05). */
export function parseAndValidateBackupJson(rawJson: string, declaredBytes?: number): ParseBackupResult {
  if ((declaredBytes ?? new TextEncoder().encode(rawJson).byteLength) > MAX_BACKUP_BYTES) {
    return { ok: false, error: OVERSIZED_BACKUP_ERROR };
  }
  let parsed: unknown;
  try { parsed = JSON.parse(rawJson); } catch { return { ok: false, error: INVALID_BACKUP_ERROR }; }
  if (!isObj(parsed) || parsed.app !== 'Raquo' || typeof parsed.schemaVersion !== 'number' || !isIso(parsed.exportedAt) || !isObj(parsed.tables)) {
    return { ok: false, error: INVALID_BACKUP_ERROR };
  }
  if (parsed.schemaVersion !== SCHEMA_VERSION) return { ok: false, error: UNSUPPORTED_SCHEMA_ERROR };

  const out = {} as Record<TableName, object[]>;
  let strippedFieldCount = 0;
  for (const name of TABLE_NAMES) {
    const rawList = parsed.tables[name];
    if (!Array.isArray(rawList)) return { ok: false, error: INVALID_BACKUP_ERROR };
    const cleanRows: object[] = [];
    for (const item of rawList) {
      if (!isObj(item)) return { ok: false, error: INVALID_BACKUP_ERROR };
      const clean = ROW_PARSERS[name](item);
      if (!clean) return { ok: false, error: INVALID_BACKUP_ERROR };
      strippedFieldCount += Math.max(0, Object.keys(item).length - Object.keys(clean).length);
      cleanRows.push(clean);
    }
    out[name] = cleanRows;
  }
  const tables = out as unknown as RaquoBackupTables;
  if (
    tables.user_settings.length > 1
    || new Set(tables.courses.map((c) => c.code)).size !== tables.courses.length
    || new Set(tables.block_exceptions.map((e) => `${e.fixed_block_id}:${e.exception_date}`)).size !== tables.block_exceptions.length
    || new Set(tables.nightly_reflections.map((r) => r.reflection_date)).size !== tables.nightly_reflections.length
  ) return { ok: false, error: INVALID_BACKUP_ERROR };

  const { counts, totalRecords } = buildCounts(tables);
  return { ok: true, preview: { payload: { app: 'Raquo', schemaVersion: SCHEMA_VERSION, exportedAt: parsed.exportedAt, tables }, counts, totalRecords, strippedFieldCount } };
}

/** Replaces all 9 IndexedDB stores in one atomic Dexie transaction; rolls back completely on any error. */
export async function restoreBackupAtomically(db: RaquoDatabase, payload: RaquoBackupPayload): Promise<BackupTableCounts> {
  await db.transaction('rw', db.tables, async () => {
    await Promise.all(TABLE_NAMES.map((name) => db.table(name).clear()));
    const settingsRows = payload.tables.user_settings.length > 0
      ? payload.tables.user_settings
      : [createDefaultUserSettings(payload.exportedAt)];
    await db.user_settings.bulkAdd(settingsRows);
    for (const name of TABLE_NAMES) {
      if (name === 'user_settings' || payload.tables[name].length === 0) continue;
      await db.table(name).bulkAdd(payload.tables[name]);
    }
  });
  return buildCounts(payload.tables).counts;
}
