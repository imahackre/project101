import type { RaquoDatabase } from './database';
import { deleteCourse } from './integrity';
import type { Course, FixedBlock } from './types';
import { isUtcIso, nowUtcIso } from '../engine/time';

export const COURSE_COLOR_PRESETS = [
  '#38bdf8', '#a78bfa', '#34d399', '#fbbf24', '#f472b6', '#fb923c',
] as const;
export const DEFAULT_COURSE_COLOR = COURSE_COLOR_PRESETS[0];

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const CLASS_SUFFIX_RE = /\s+(?:lecture|lec|laboratory|lab)$/i;

export interface CourseDraft {
  code: string;
  name: string;
  color_hex?: string;
}

export interface CourseValidationErrors {
  code?: string;
  name?: string;
  color_hex?: string;
}

export function validateCourseDraft(draft: CourseDraft): CourseValidationErrors {
  const errors: CourseValidationErrors = {};
  const code = draft.code.trim();
  const name = draft.name.trim();
  const color = draft.color_hex ?? DEFAULT_COURSE_COLOR;
  if (code.length === 0) errors.code = 'Add a course code';
  else if (code.length > 20) errors.code = 'Course code must be 20 characters or fewer';
  if (name.length === 0) errors.name = 'Add a course name';
  else if (name.length > 80) errors.name = 'Course name must be 80 characters or fewer';
  if (!HEX_COLOR_RE.test(color)) errors.color_hex = 'Choose a valid hex color';
  return errors;
}

/** Extracts the base course name from a schedule class title (e.g. `CHEM 101 Laboratory` -> `CHEM 101`). */
export function extractCourseNameFromClassTitle(rawTitle: string): string {
  const trimmed = rawTitle.trim();
  if (trimmed.length === 0) return '';
  const stripped = trimmed.replace(CLASS_SUFFIX_RE, '').trim();
  return stripped.length > 0 ? stripped : trimmed;
}

/** Formats a course label without duplicating identical code/name strings. */
export function formatCourseOptionLabel(course: Pick<Course, 'code' | 'name'>): string {
  const code = course.code.trim();
  const name = course.name.trim();
  if (name.length === 0) return code;
  if (code.length === 0 || name.toLowerCase().startsWith(code.toLowerCase())) return name;
  return `${code} - ${name}`;
}

/** Returns only courses that correspond to class blocks currently in the user's weekly schedule. */
export function selectScheduleCourses(
  courses: readonly Course[],
  blocks: readonly FixedBlock[],
): Course[] {
  const classBlocks = blocks.filter((b) => b.block_type === 'class');
  if (classBlocks.length === 0) return [];

  const byId = new Map(courses.map((c) => [c.id, c]));
  const matched = new Map<number, Course>();

  for (const block of classBlocks) {
    if (block.course_id !== null) {
      const linked = byId.get(block.course_id);
      if (linked) {
        matched.set(linked.id, linked);
        continue;
      }
    }
    const baseKey = extractCourseNameFromClassTitle(block.title).toLowerCase();
    if (baseKey.length === 0) continue;
    const found = courses.find(
      (c) => c.code.trim().toLowerCase() === baseKey || c.name.trim().toLowerCase() === baseKey,
    );
    if (found) matched.set(found.id, found);
  }

  return [...matched.values()].sort(
    (a, b) => formatCourseOptionLabel(a).localeCompare(formatCourseOptionLabel(b)) || a.id - b.id,
  );
}

export async function listCourses(db: RaquoDatabase): Promise<Course[]> {
  const rows = await db.courses.toArray();
  return rows.sort((a, b) => a.code.localeCompare(b.code) || a.id - b.id);
}

/** Finds or creates a course inside an active readwrite transaction covering `db.courses`. */
export async function ensureCourseForScheduleClassInTx(
  db: RaquoDatabase,
  rawClassTitle: string,
  nowIso = nowUtcIso(),
): Promise<Course> {
  const baseName = extractCourseNameFromClassTitle(rawClassTitle);
  if (baseName.length === 0) throw new RangeError('Add a class name');
  const fullName = baseName.slice(0, 80);
  const baseKey = fullName.toLowerCase();

  const existing = await db.courses.toArray();
  const match = existing.find(
    (c) => c.name.trim().toLowerCase() === baseKey || c.code.trim().toLowerCase() === baseKey,
  );
  if (match) return match;

  const takenCodes = new Set(existing.map((c) => c.code.trim().toLowerCase()));
  let candidateCode = fullName.slice(0, 20).trim();
  if (candidateCode.length === 0) candidateCode = 'CLASS';
  let suffix = 2;
  while (takenCodes.has(candidateCode.toLowerCase())) {
    const tag = ` ${suffix}`;
    candidateCode = `${fullName.slice(0, Math.max(1, 20 - tag.length)).trim()}${tag}`;
    suffix += 1;
  }

  const colorHex = COURSE_COLOR_PRESETS[existing.length % COURSE_COLOR_PRESETS.length] ?? DEFAULT_COURSE_COLOR;
  const payload: Omit<Course, 'id'> = {
    code: candidateCode,
    name: fullName,
    color_hex: colorHex.toLowerCase(),
    ema_time_multiplier: 1.0,
    created_at: nowIso,
  };
  const id = await db.courses.add(payload);
  return { id, ...payload };
}

export async function ensureCourseForScheduleClass(
  db: RaquoDatabase,
  rawClassTitle: string,
  nowIso = nowUtcIso(),
): Promise<Course> {
  if (!isUtcIso(nowIso)) throw new RangeError('Expected valid UTC ISO-8601 timestamp');
  return db.transaction('rw', db.courses, async () => ensureCourseForScheduleClassInTx(db, rawClassTitle, nowIso));
}

/** Backfills `course_id` for any existing schedule class blocks that are not yet linked to a course. */
export async function syncCoursesForScheduleClasses(
  db: RaquoDatabase,
  nowIso = nowUtcIso(),
): Promise<void> {
  if (!isUtcIso(nowIso)) throw new RangeError('Expected valid UTC ISO-8601 timestamp');
  await db.transaction('rw', [db.fixed_blocks, db.courses], async () => {
    const blocks = await db.fixed_blocks.toArray();
    for (const block of blocks) {
      if (block.block_type !== 'class') continue;
      if (block.course_id !== null && (await db.courses.get(block.course_id)) !== undefined) continue;
      const course = await ensureCourseForScheduleClassInTx(db, block.title, nowIso);
      await db.fixed_blocks.update(block.id, { course_id: course.id });
    }
  });
}

export async function createCourse(
  db: RaquoDatabase,
  draft: CourseDraft,
  nowIso = nowUtcIso(),
): Promise<Course> {
  const firstError = Object.values(validateCourseDraft(draft))[0];
  if (firstError !== undefined) throw new RangeError(firstError);
  if (!isUtcIso(nowIso)) throw new RangeError('Expected valid UTC ISO-8601 timestamp');

  return db.transaction('rw', db.courses, async () => {
    const code = draft.code.trim();
    const existing = await db.courses.toArray();
    if (existing.some((c) => c.code.toLowerCase() === code.toLowerCase())) {
      throw new RangeError('Course code already exists');
    }
    const payload: Omit<Course, 'id'> = {
      code,
      name: draft.name.trim(),
      color_hex: (draft.color_hex ?? DEFAULT_COURSE_COLOR).toLowerCase(),
      ema_time_multiplier: 1.0,
      created_at: nowIso,
    };
    const id = await db.courses.add(payload);
    return { id, ...payload };
  });
}

export async function removeCourse(db: RaquoDatabase, courseId: number): Promise<void> {
  await deleteCourse(db, courseId);
}
