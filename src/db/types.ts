export type BinaryFlag = 0 | 1;
export type BlockType = 'class' | 'workout' | 'org' | 'personal';
export type DayOfWeek = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export type LocationTag = 'campus' | 'home' | 'other';
export type BlockExceptionAction = 'canceled' | 'rescheduled';
export type GoalType = 'exam' | 'project';
export type TaskDomain = 'study' | 'errand';
export type EnergyLevel = 'low' | 'medium' | 'high';
export type ContextTag = 'any' | 'phone' | 'laptop' | 'campus' | 'home';
export type PriorityWeight = 'low' | 'medium' | 'high';
export type TaskStatus = 'open' | 'done' | 'archived';
export type TaskEventCategory = 'task' | 'break' | 'movement';
export type TaskEventAction = 'started' | 'partial' | 'completed' | 'snoozed' | 'rolled_over' | 'shrunk' | 'override';
export type BlockerReason = 'on_track' | 'underestimated_time' | 'low_energy' | 'surprise_workload';

export const TABLE_NAMES = [
  'user_settings', 'courses', 'fixed_blocks', 'block_exceptions',
  'goals', 'tasks', 'triage_sessions', 'task_events', 'nightly_reflections',
] as const;

export type TableName = (typeof TABLE_NAMES)[number];

export interface UserSettings {
  id: 1;
  target_bedtime: string;
  anchor_wake_earliest: string;
  anchor_wake_latest: string;
  default_commute_mins: number;
  onboarding_completed: BinaryFlag;
  updated_at: string;
}

export interface Course {
  id: number;
  code: string;
  name: string;
  color_hex: string;
  ema_time_multiplier: number;
  created_at: string;
}

export interface FixedBlock {
  id: number;
  course_id: number | null;
  title: string;
  block_type: BlockType;
  day_of_week: DayOfWeek;
  start_time: string;
  end_time: string;
  location_tag: LocationTag;
  is_active: BinaryFlag;
}

export interface BlockException {
  id: number;
  fixed_block_id: number;
  exception_date: string;
  action: BlockExceptionAction;
  new_start_time: string | null;
  new_end_time: string | null;
  created_at: string;
}

export interface Goal {
  id: number;
  course_id: number | null;
  title: string;
  goal_type: GoalType;
  due_at: string;
  total_est_minutes: number;
  total_sessions: number;
  created_at: string;
}

export interface Task {
  id: number;
  parent_goal_id: number | null;
  session_index: number | null;
  course_id: number | null;
  domain: TaskDomain;
  title: string;
  first_tiny_step: string | null;
  due_at: string | null;
  target_date: string | null;
  est_minutes: number;
  remaining_minutes: number;
  actual_minutes: number;
  energy_level: EnergyLevel;
  context_tag: ContextTag;
  priority_weight: PriorityWeight;
  is_heavy: BinaryFlag;
  status: TaskStatus;
  snoozed_until: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface TriageSession {
  id: number;
  energy_level: EnergyLevel;
  available_minutes: number;
  context_tag: ContextTag;
  created_at: string;
}

export interface TaskEvent {
  id: number;
  session_id: number | null;
  task_id: number | null;
  event_category: TaskEventCategory;
  action: TaskEventAction;
  minutes_logged: number;
  created_at: string;
}

export interface NightlyReflection {
  id: number;
  reflection_date: string;
  blocker_reason: BlockerReason;
  tasks_completed: number;
  focus_minutes: number;
  created_at: string;
}
