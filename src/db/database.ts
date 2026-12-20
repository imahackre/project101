import Dexie, { type DexieOptions, type EntityTable } from 'dexie';
import type {
  BlockException, Course, FixedBlock, Goal, NightlyReflection,
  TableName, Task, TaskEvent, TriageSession, UserSettings,
} from './types';

export const PULSEPLAN_DB_NAME = 'PulsePlanDB';
export const SCHEMA_VERSION = 1;

/**
 * Dexie v1 store definitions mirroring blueprint Section 6 (9 tables + 4 compound indexes).
 * IndexedDB omits records with `null` key components from compound indexes, so queries
 * for all open tasks must use `.where('status').equals('open')` and filter nullable
 * `snoozed_until` / `due_at` values in TypeScript.
 */
export const V1_STORES: Record<TableName, string> = {
  user_settings: 'id',
  courses: '++id, &code',
  fixed_blocks: '++id, course_id, day_of_week, is_active',
  block_exceptions: '++id, &[fixed_block_id+exception_date], [exception_date+fixed_block_id], fixed_block_id',
  goals: '++id, course_id, due_at',
  tasks: '++id, [status+snoozed_until+due_at], [parent_goal_id+session_index], status, course_id, parent_goal_id, due_at, target_date',
  triage_sessions: '++id, created_at',
  task_events: '++id, [task_id+created_at], session_id, task_id, created_at',
  nightly_reflections: '++id, &reflection_date',
};

export class PulsePlanDatabase extends Dexie {
  user_settings!: EntityTable<UserSettings, 'id'>;
  courses!: EntityTable<Course, 'id'>;
  fixed_blocks!: EntityTable<FixedBlock, 'id'>;
  block_exceptions!: EntityTable<BlockException, 'id'>;
  goals!: EntityTable<Goal, 'id'>;
  tasks!: EntityTable<Task, 'id'>;
  triage_sessions!: EntityTable<TriageSession, 'id'>;
  task_events!: EntityTable<TaskEvent, 'id'>;
  nightly_reflections!: EntityTable<NightlyReflection, 'id'>;

  constructor(name = PULSEPLAN_DB_NAME, options?: DexieOptions) {
    super(name, options);
    this.version(SCHEMA_VERSION).stores(V1_STORES);
  }
}

export function createPulsePlanDatabase(name = PULSEPLAN_DB_NAME, options?: DexieOptions): PulsePlanDatabase {
  return new PulsePlanDatabase(name, options);
}

export const db = new PulsePlanDatabase();

export function createDefaultUserSettings(nowIso = new Date().toISOString()): UserSettings {
  return {
    id: 1,
    target_bedtime: '23:30',
    anchor_wake_earliest: '07:00',
    anchor_wake_latest: '07:45',
    default_commute_mins: 25,
    onboarding_completed: 0,
    updated_at: nowIso,
  };
}

export async function ensureUserSettings(database: PulsePlanDatabase, nowIso?: string): Promise<UserSettings> {
  return database.transaction('rw', database.user_settings, async () => {
    const existing = await database.user_settings.get(1);
    if (existing !== undefined) return existing;
    const defaults = createDefaultUserSettings(nowIso);
    await database.user_settings.add(defaults);
    return defaults;
  });
}
