import type { RaquoDatabase } from './database';
import { deleteCourse } from './integrity';
import type { Course } from './types';
import { isUtcIso, nowUtcIso } from '../engine/time';

export const COURSE_COLOR_PRESETS = [
  '#38bdf8', '#a78bfa', '#34d399', '#fbbf24', '#f472b6', '#fb923c',
] as const;
export const DEFAULT_COURSE_COLOR = COURSE_COLOR_PRESETS[0];

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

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

export async function listCourses(db: RaquoDatabase): Promise<Course[]> {
  const rows = await db.courses.toArray();
  return rows.sort((a, b) => a.code.localeCompare(b.code) || a.id - b.id);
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
