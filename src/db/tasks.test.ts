import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createCourse, listCourses, removeCourse, validateCourseDraft } from './courses';
import { createRaquoDatabase, type RaquoDatabase } from './database';
import {
  createQuickTask, DEFAULT_QUICK_CAPTURE_DRAFT, listEligibleOpenTasks, removeTask,
  updateQuickTask, validateQuickCaptureDraft,
} from './tasks';

const NOW = '2026-12-21T04:00:00.000Z';

describe('Quick Capture task and course CRUD (US-03 T-03.1)', () => {
  let db: RaquoDatabase;
  beforeEach(() => {
    db = createRaquoDatabase(`raquo-tasks-${Math.random().toString(36).slice(2)}`, {
      indexedDB: new IDBFactory(), IDBKeyRange,
    });
  });
  afterEach(async () => { db.close(); await db.delete(); });

  it('persists a Quick Capture errand with prefilled defaults into the open candidate pool (Scenario 1)', async () => {
    expect(DEFAULT_QUICK_CAPTURE_DRAFT).toMatchObject({
      domain: 'study', est_minutes: 30, energy_level: 'medium', context_tag: 'any', priority_weight: 'medium',
    });
    const saved = await createQuickTask(db, {
      title: '  Submit scholarship form  ',
      domain: 'errand',
      first_tiny_step: '  Open the registrar portal  ',
    }, NOW);
    expect(saved).toMatchObject({
      title: 'Submit scholarship form', domain: 'errand',
      first_tiny_step: 'Open the registrar portal',
      est_minutes: 30, remaining_minutes: 30, actual_minutes: 0,
      energy_level: 'medium', context_tag: 'any', priority_weight: 'medium',
      is_heavy: 0, status: 'open', created_at: NOW, completed_at: null, snoozed_until: null,
    });
    expect(await listEligibleOpenTasks(db, NOW)).toEqual([saved]);
  });

  it('rejects blank title with "Add a title" and enforces duration and timestamp bounds (Scenario 2)', async () => {
    expect(validateQuickCaptureDraft({ title: '   ' })).toEqual({ title: 'Add a title' });
    await expect(createQuickTask(db, { title: '' }, NOW)).rejects.toThrow('Add a title');
    expect(await db.tasks.count()).toBe(0);

    expect(validateQuickCaptureDraft({ title: 'x'.repeat(121) }).title).toBeDefined();
    for (const badMin of [4, 601, 12.5]) {
      expect(validateQuickCaptureDraft({ title: 'Read', est_minutes: badMin }).est_minutes).toBeDefined();
    }
    expect(validateQuickCaptureDraft({ title: 'Read', due_at: '2026-12-22T10:00:00+08:00' }).due_at).toBeDefined();
    expect(validateQuickCaptureDraft({ title: 'Read', target_date: '2026-02-30' }).target_date).toBeDefined();

    const shortHeavy = await createQuickTask(db, { title: 'Tiny check', est_minutes: 5, is_heavy: 1 }, NOW);
    const longTask = await createQuickTask(db, { title: 'Capstone', est_minutes: 600 }, NOW);
    expect([shortHeavy.remaining_minutes, shortHeavy.is_heavy, longTask.remaining_minutes]).toEqual([5, 1, 600]);
  });

  it('manages courses with hex color validation, duplicate rejection, and FK nullification', async () => {
    expect(validateCourseDraft({ code: '', name: '', color_hex: 'blue' })).toEqual({
      code: 'Add a course code', name: 'Add a course name', color_hex: 'Choose a valid hex color',
    });
    const course = await createCourse(db, { code: 'CS215', name: 'Algorithms', color_hex: '#A78BFA' }, NOW);
    expect(course).toMatchObject({ code: 'CS215', color_hex: '#a78bfa', ema_time_multiplier: 1.0 });
    expect(await listCourses(db)).toEqual([course]);
    await expect(createCourse(db, { code: 'cs215', name: 'Dup' }, NOW)).rejects.toThrow('Course code already exists');
    await expect(createQuickTask(db, { title: 'HW', course_id: 999 }, NOW)).rejects.toThrow('Course not found');

    const task = await createQuickTask(db, { title: 'Problem Set 3', course_id: course.id }, NOW);
    expect(task.course_id).toBe(course.id);
    const errandWithCourse = await createQuickTask(
      db,
      { title: 'Pick up laundry', domain: 'errand', course_id: course.id },
      NOW,
    );
    expect(errandWithCourse.course_id).toBeNull();
    await removeCourse(db, course.id);
    expect((await db.tasks.get(task.id))?.course_id).toBeNull();
  });

  it('filters done, archived, and future-snoozed tasks and sorts eligible tasks by earliest due_at', async () => {
    const noDue = await createQuickTask(db, { title: 'No due' }, '2026-12-21T04:01:00.000Z');
    const laterDue = await createQuickTask(db, { title: 'Later', due_at: '2026-12-23T00:00:00.000Z' }, NOW);
    const soonDue = await createQuickTask(db, { title: 'Soon', due_at: '2026-12-22T00:00:00.000Z' }, NOW);
    const doneTask = await createQuickTask(db, { title: 'Done' }, NOW);
    const snoozed = await createQuickTask(db, { title: 'Snoozed' }, NOW);
    const expiredSnooze = await createQuickTask(db, { title: 'Expired snooze' }, NOW);

    await db.tasks.update(doneTask.id, { status: 'done', completed_at: NOW });
    await db.tasks.update(snoozed.id, { snoozed_until: '2026-12-21T06:00:00.000Z' });
    await db.tasks.update(expiredSnooze.id, { snoozed_until: '2026-12-21T03:30:00.000Z' });

    const eligible = await listEligibleOpenTasks(db, NOW);
    expect(eligible.map((t) => t.id)).toEqual([soonDue.id, laterDue.id, expiredSnooze.id, noDue.id]);
  });

  it('updates backlog task details (clearing course when switched to errand) and removes task cleanly', async () => {
    const course = await createCourse(db, { code: 'BIO101', name: 'Biology', color_hex: '#10b981' }, NOW);
    const task = await createQuickTask(db, {
      title: 'Read Chapter 2',
      domain: 'study',
      course_id: course.id,
      est_minutes: 30,
      energy_level: 'medium',
      context_tag: 'laptop',
    }, NOW);

    const editedStudy = await updateQuickTask(db, task.id, {
      title: '  Read Chapter 2 & 3  ',
      domain: 'study',
      course_id: course.id,
      est_minutes: 45,
      energy_level: 'high',
      context_tag: 'campus',
      priority_weight: 'high',
      first_tiny_step: 'Open lecture slides',
      is_heavy: 1,
    });
    expect(editedStudy).toMatchObject({
      id: task.id,
      title: 'Read Chapter 2 & 3',
      course_id: course.id,
      est_minutes: 45,
      remaining_minutes: 45,
      energy_level: 'high',
      context_tag: 'campus',
      priority_weight: 'high',
      first_tiny_step: 'Open lecture slides',
      is_heavy: 1,
    });

    const switchedToErrand = await updateQuickTask(db, task.id, {
      title: 'Return bio lab coat',
      domain: 'errand',
      course_id: course.id,
      est_minutes: 20,
    });
    expect(switchedToErrand.domain).toBe('errand');
    expect(switchedToErrand.course_id).toBeNull();
    expect(switchedToErrand.remaining_minutes).toBe(20);

    await removeTask(db, task.id);
    expect(await db.tasks.get(task.id)).toBeUndefined();
  });
});
