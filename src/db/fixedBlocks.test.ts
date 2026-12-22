import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createCourse, extractCourseNameFromClassTitle, formatCourseOptionLabel, listCourses, selectScheduleCourses,
} from './courses';
import { createRaquoDatabase, type RaquoDatabase } from './database';
import {
  addMinutesToHHMM, findOverlappingFixedBlocks, formatScheduleBlockTitle, listFixedBlocks,
  OVERLAP_NOTICE, removeFixedBlock, saveFixedBlock, saveFixedBlocksForDays,
  toggleFixedBlockActive, validateFixedBlockDraft, type FixedBlockDraft,
} from './fixedBlocks';
import { upsertBlockException } from './integrity';
import { computeTodayFreeGaps } from '../engine/gaps';

const TZ = 'Asia/Manila';
const MON_0900 = '2026-12-21T01:00:00.000Z';
const cs215Draft = (overrides: Partial<FixedBlockDraft> = {}): FixedBlockDraft => ({
  title: 'CS215 Lecture', block_type: 'class', day_of_week: 0,
  start_time: '10:00', end_time: '11:30', location_tag: 'campus', ...overrides,
});

describe('fixed-block CRUD, validation, overlap checks, and Layer 1 free gaps (US-05 T-05.1)', () => {
  let db: RaquoDatabase;
  beforeEach(() => {
    db = createRaquoDatabase(`raquo-fb-${Math.random().toString(36).slice(2)}`, { indexedDB: new IDBFactory(), IDBKeyRange });
  });
  afterEach(async () => { db.close(); await db.delete(); });

  it('stores active Monday block and excludes 10:00-11:30 from Monday free gaps (Scenario 1)', async () => {
    const saved = await saveFixedBlock(db, cs215Draft({ title: '  CS215 Lecture  ' }));
    expect(saved.record).toMatchObject({ title: 'CS215 Lecture', is_active: 1, day_of_week: 0 });
    expect(saved.overlapNotice).toBeNull();
    const blocks = await listFixedBlocks(db);
    expect(blocks).toHaveLength(1);
    const res = computeTodayFreeGaps({
      nowIso: MON_0900, timeZone: TZ, targetBedtime: '23:30', fixedBlocks: blocks, exceptions: [],
    });
    expect(res.gaps.map((g) => [g.startIso, g.endIso, g.durationMinutes])).toEqual([
      ['2026-12-21T01:00:00.000Z', '2026-12-21T02:00:00.000Z', 60],
      ['2026-12-21T03:30:00.000Z', '2026-12-21T15:30:00.000Z', 720],
    ]);
    expect(res.totalFreeMinutes).toBe(780);
  });

  it('blocks saving when end_time <= start_time, title is blank, or HH:MM is invalid (Scenario 2)', async () => {
    expect(validateFixedBlockDraft(cs215Draft({ day_of_week: 1, start_time: '14:00', end_time: '13:30' })))
      .toEqual({ end_time: 'End time must be after start time' });
    expect(validateFixedBlockDraft(cs215Draft({ start_time: '14:00', end_time: '14:00' })))
      .toEqual({ end_time: 'End time must be after start time' });
    expect(validateFixedBlockDraft(cs215Draft({ title: '   ' }))).toEqual({ title: 'Add a title' });
    expect(validateFixedBlockDraft(cs215Draft({ start_time: '25:00' }))).toEqual({ start_time: 'Enter a valid time (HH:MM)' });
    await expect(saveFixedBlock(db, cs215Draft({ start_time: '14:00', end_time: '13:30' })))
      .rejects.toThrow('End time must be after start time');
    expect(await listFixedBlocks(db)).toEqual([]);
  });

  it('allows overlapping blocks with notice and merges them cleanly in Layer 1 while dropping < 10m slivers', async () => {
    const first = await saveFixedBlock(db, cs215Draft());
    const second = await saveFixedBlock(db, cs215Draft({
      title: 'Gym', block_type: 'workout', start_time: '11:00', end_time: '12:00',
    }));
    expect(second.overlappingIds).toEqual([first.record.id]);
    expect(second.overlapNotice).toBe(OVERLAP_NOTICE);
    const res = computeTodayFreeGaps({
      nowIso: '2026-12-21T01:52:00.000Z', timeZone: TZ, targetBedtime: '23:30',
      fixedBlocks: await listFixedBlocks(db), exceptions: [],
    });
    expect(res.busy.map((b) => [b.startIso, b.endIso])).toEqual([['2026-12-21T02:00:00.000Z', '2026-12-21T04:00:00.000Z']]);
    expect(res.gaps.map((g) => [g.startIso, g.endIso, g.durationMinutes])).toEqual([
      ['2026-12-21T04:00:00.000Z', '2026-12-21T15:30:00.000Z', 690],
    ]);
  });

  it('edits without self-overlap, toggles active state to recompute gaps, and cascades delete', async () => {
    const { record } = await saveFixedBlock(db, cs215Draft());
    expect(findOverlappingFixedBlocks(cs215Draft(), [record], record.id)).toEqual([]);
    const edited = await saveFixedBlock(db, cs215Draft({ start_time: '10:30', end_time: '12:00' }), record.id);
    expect(edited.overlapNotice).toBeNull();
    expect(edited.record.start_time).toBe('10:30');
    await toggleFixedBlockActive(db, record.id, 0);
    const free = computeTodayFreeGaps({
      nowIso: MON_0900, timeZone: TZ, targetBedtime: '23:30', fixedBlocks: await listFixedBlocks(db), exceptions: [],
    });
    expect(free.totalFreeMinutes).toBe(870);
    await upsertBlockException(db, {
      fixed_block_id: record.id, exception_date: '2026-12-21', action: 'canceled', new_start_time: null, new_end_time: null,
    });
    await removeFixedBlock(db, record.id);
    expect(await listFixedBlocks(db)).toEqual([]);
    expect(await db.block_exceptions.count()).toBe(0);
  });

  it('handles post-midnight target bedtime and already-past bedtime cutoffs', () => {
    expect(computeTodayFreeGaps({
      nowIso: '2026-12-21T14:00:00.000Z', timeZone: TZ, targetBedtime: '00:30', fixedBlocks: [], exceptions: [],
    }).totalFreeMinutes).toBe(150);
    expect(computeTodayFreeGaps({
      nowIso: '2026-12-21T15:45:00.000Z', timeZone: TZ, targetBedtime: '23:30', fixedBlocks: [], exceptions: [],
    })).toMatchObject({ gaps: [], totalFreeMinutes: 0 });
  });

  it('saves repeating weekly blocks across multiple days atomically and formats Lecture/Laboratory titles', async () => {
    expect(formatScheduleBlockTitle('CS201', 'lecture')).toBe('CS201 Lecture');
    expect(formatScheduleBlockTitle('CS201 Lecture', 'lecture')).toBe('CS201 Lecture');
    expect(formatScheduleBlockTitle('CHEM 101', 'laboratory')).toBe('CHEM 101 Laboratory');
    expect(formatScheduleBlockTitle('CHEM 101 Lab', 'laboratory')).toBe('CHEM 101 Lab');
    expect(formatScheduleBlockTitle('Morning Run', 'workout')).toBe('Morning Run');
    expect(addMinutesToHHMM('09:00', 90)).toBe('10:30');
    expect(addMinutesToHHMM('13:30', 180)).toBe('16:30');
    expect(addMinutesToHHMM('23:00', 120)).toBe('23:59');

    const batch = await saveFixedBlocksForDays(
      db,
      {
        title: formatScheduleBlockTitle('CHEM 101', 'laboratory'),
        block_type: 'class',
        start_time: '13:00',
        end_time: addMinutesToHHMM('13:00', 180),
        location_tag: 'campus',
      },
      [4, 0, 2, 0],
    );
    expect(batch.records.map((r) => r.day_of_week)).toEqual([0, 2, 4]);
    expect(batch.records.every((r) => r.title === 'CHEM 101 Laboratory' && r.end_time === '16:00')).toBe(true);
    expect(batch.overlapNotice).toBeNull();
    expect(await listFixedBlocks(db)).toHaveLength(3);

    const overlapping = await saveFixedBlocksForDays(
      db,
      {
        title: 'Club Meeting',
        block_type: 'org',
        start_time: '15:00',
        end_time: '16:30',
        location_tag: 'campus',
      },
      [1, 2],
    );
    expect(overlapping.records).toHaveLength(2);
    expect(overlapping.overlapNotice).toBe(OVERLAP_NOTICE);
    expect(overlapping.overlappingIds).toHaveLength(1);

    await expect(saveFixedBlocksForDays(db, {
      title: 'Empty days', block_type: 'class', start_time: '08:00', end_time: '09:00', location_tag: 'campus',
    }, [])).rejects.toThrow('Pick at least one day of the week');
  });

  it('auto-links scheduled Lecture/Lab classes to courses and exposes only scheduled courses', async () => {
    expect(extractCourseNameFromClassTitle('CHEM 101 Laboratory')).toBe('CHEM 101');
    expect(extractCourseNameFromClassTitle('CS201 Lecture')).toBe('CS201');
    expect(extractCourseNameFromClassTitle('Calculus II')).toBe('Calculus II');
    expect(formatCourseOptionLabel({ code: 'CHEM 101', name: 'CHEM 101' })).toBe('CHEM 101');
    expect(formatCourseOptionLabel({ code: 'CS201', name: 'Data Structures' })).toBe('CS201 - Data Structures');

    const unscheduled = await createCourse(db, { code: 'HIST 101', name: 'World History' });
    const labBatch = await saveFixedBlocksForDays(
      db,
      {
        title: formatScheduleBlockTitle('CHEM 101', 'laboratory'),
        block_type: 'class',
        start_time: '10:00',
        end_time: '12:00',
        location_tag: 'campus',
      },
      [1, 3],
    );
    const lecSameCourse = await saveFixedBlock(db, {
      title: formatScheduleBlockTitle('CHEM 101', 'lecture'),
      block_type: 'class',
      day_of_week: 0,
      start_time: '09:00',
      end_time: '10:30',
      location_tag: 'campus',
    });
    const gym = await saveFixedBlock(db, {
      title: 'Campus Gym',
      block_type: 'workout',
      day_of_week: 2,
      start_time: '17:00',
      end_time: '18:00',
      location_tag: 'campus',
    });

    expect(labBatch.records[0]?.course_id).not.toBeNull();
    expect(lecSameCourse.record.course_id).toBe(labBatch.records[0]?.course_id);
    expect(gym.record.course_id).toBeNull();

    const allCourses = await listCourses(db);
    const allBlocks = await listFixedBlocks(db);
    const exposed = selectScheduleCourses(allCourses, allBlocks);
    expect(exposed.map((c) => c.name)).toEqual(['CHEM 101']);
    expect(exposed.some((c) => c.id === unscheduled.id)).toBe(false);
  });
});
