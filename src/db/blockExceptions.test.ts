import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  canShiftBlockTime, selectCurrentOrUpcomingBlock, shiftBlockTimes,
} from '../engine/blockExceptions';
import { computeCurrentGapBadge } from '../engine/checkin';
import { computeTodayFreeGaps } from '../engine/gaps';
import {
  cancelBlockForDate, listBlockExceptions, rescheduleBlockForDate, undoBlockException,
} from './blockExceptions';
import { createRaquoDatabase, type RaquoDatabase } from './database';
import { saveFixedBlock } from './fixedBlocks';

describe('Class Canceled and Moved block exceptions (US-12 T-12.1)', () => {
  let db: RaquoDatabase;
  beforeEach(() => {
    db = createRaquoDatabase(`raquo-ex-${Math.random().toString(36).slice(2)}`, { indexedDB: new IDBFactory(), IDBKeyRange });
  });
  afterEach(async () => { db.close(); await db.delete(); });

  it('Scenario 1: canceling CS215 expands the gap across 10:00-11:30 immediately and undo restores it', async () => {
    // 2026-12-21 is Monday (day_of_week = 0)
    const { record: cs215 } = await saveFixedBlock(db, {
      title: 'CS215', block_type: 'class', day_of_week: 0, start_time: '10:00', end_time: '11:30', location_tag: 'campus',
    });
    const nowIso = '2026-12-21T09:50:00.000Z';
    const blocks = [cs215];

    const beforePill = selectCurrentOrUpcomingBlock({ nowIso, timeZone: 'UTC', fixedBlocks: blocks, exceptions: [] });
    expect(beforePill).toMatchObject({ fixedBlockId: cs215.id, title: 'CS215', status: 'upcoming', startTime: '10:00', endTime: '11:30' });
    expect(computeCurrentGapBadge({ nowIso, timeZone: 'UTC', targetBedtime: '23:30', fixedBlocks: blocks, exceptions: [] }).label)
      .toBe('10m free until CS215');

    const canceled = await cancelBlockForDate(db, { fixedBlockId: cs215.id, exceptionDate: '2026-12-21', nowIso });
    expect(canceled.record).toMatchObject({ action: 'canceled', new_start_time: null, new_end_time: null });
    const afterEx = await listBlockExceptions(db);
    expect(selectCurrentOrUpcomingBlock({ nowIso, timeZone: 'UTC', fixedBlocks: blocks, exceptions: afterEx })).toBeNull();
    expect(computeCurrentGapBadge({ nowIso, timeZone: 'UTC', targetBedtime: '23:30', fixedBlocks: blocks, exceptions: afterEx }).label)
      .toBe('820m free until bedtime');
    expect(computeTodayFreeGaps({ nowIso, timeZone: 'UTC', targetBedtime: '23:30', fixedBlocks: blocks, exceptions: afterEx }).totalFreeMinutes)
      .toBe(820);

    await undoBlockException(db, canceled.undo);
    expect(await listBlockExceptions(db)).toHaveLength(0);
    expect(computeCurrentGapBadge({ nowIso, timeZone: 'UTC', targetBedtime: '23:30', fixedBlocks: blocks, exceptions: [] }).label)
      .toBe('10m free until CS215');
  });

  it('shifts Moved / Delayed blocks (+30m, cumulative +1h, midnight end wrap) and guards past-midnight starts', async () => {
    const { record: cs215 } = await saveFixedBlock(db, {
      title: 'CS215', block_type: 'class', day_of_week: 0, start_time: '10:00', end_time: '11:30', location_tag: 'campus',
    });
    const nowIso = '2026-12-21T09:50:00.000Z';

    const moved30 = await rescheduleBlockForDate(db, { fixedBlockId: cs215.id, exceptionDate: '2026-12-21', delayMinutes: 30, nowIso });
    expect(moved30.record).toMatchObject({ action: 'rescheduled', new_start_time: '10:30', new_end_time: '12:00' });
    const ex1 = await listBlockExceptions(db);
    expect(computeCurrentGapBadge({ nowIso, timeZone: 'UTC', targetBedtime: '23:30', fixedBlocks: [cs215], exceptions: ex1 }).label)
      .toBe('40m free until CS215');
    expect(selectCurrentOrUpcomingBlock({ nowIso, timeZone: 'UTC', fixedBlocks: [cs215], exceptions: ex1 }))
      .toMatchObject({ startTime: '10:30', endTime: '12:00', wasRescheduled: true });

    const movedAgain = await rescheduleBlockForDate(db, { fixedBlockId: cs215.id, exceptionDate: '2026-12-21', delayMinutes: 60, nowIso });
    expect(movedAgain.record.id).toBe(moved30.record.id);
    expect(movedAgain.record).toMatchObject({ new_start_time: '11:30', new_end_time: '13:00' });
    expect(shiftBlockTimes('22:30', '23:30', 30)).toEqual({ startTime: '23:00', endTime: '00:00' });
    expect(canShiftBlockTime('23:45', 30)).toBe(false);
    expect(() => shiftBlockTimes('23:45', '23:55', 30)).toThrow(RangeError);
  });

  it('Scenario 2: replacing delayed exception with canceled updates in place and undo restores prior delay', async () => {
    const { record: cs215 } = await saveFixedBlock(db, {
      title: 'CS215', block_type: 'class', day_of_week: 0, start_time: '10:00', end_time: '11:30', location_tag: 'campus',
    });
    const nowIso = '2026-12-21T09:50:00.000Z';
    const delayed = await rescheduleBlockForDate(db, { fixedBlockId: cs215.id, exceptionDate: '2026-12-21', delayMinutes: 30, nowIso });
    const canceled = await cancelBlockForDate(db, { fixedBlockId: cs215.id, exceptionDate: '2026-12-21', nowIso: '2026-12-21T09:52:00.000Z' });

    expect(canceled.record.id).toBe(delayed.record.id);
    expect(canceled.record.action).toBe('canceled');
    expect(await db.block_exceptions.count()).toBe(1);

    const restored = await undoBlockException(db, canceled.undo);
    expect(restored).toMatchObject({ id: delayed.record.id, action: 'rescheduled', new_start_time: '10:30', new_end_time: '12:00' });
    const exAfterUndo = await listBlockExceptions(db);
    expect(computeCurrentGapBadge({ nowIso, timeZone: 'UTC', targetBedtime: '23:30', fixedBlocks: [cs215], exceptions: exAfterUndo }).label)
      .toBe('40m free until CS215');
  });

  it('handles in-progress classes, non-UTC timezones, and PII-free errors', async () => {
    const { record: seminar } = await saveFixedBlock(db, {
      title: 'Confidential Clinical Seminar', block_type: 'class', day_of_week: 0, start_time: '10:00', end_time: '11:30', location_tag: 'campus',
    });
    // 10:15 EST in America/New_York = 15:15 UTC
    const nowNy = '2026-12-21T15:15:00.000Z';
    const currentPill = selectCurrentOrUpcomingBlock({ nowIso: nowNy, timeZone: 'America/New_York', fixedBlocks: [seminar], exceptions: [] });
    expect(currentPill).toMatchObject({ status: 'current', exceptionDate: '2026-12-21', startTime: '10:00', endTime: '11:30' });
    expect(computeCurrentGapBadge({ nowIso: nowNy, timeZone: 'America/New_York', targetBedtime: '23:30', fixedBlocks: [seminar], exceptions: [] }).reason)
      .toBe('in_block');

    await cancelBlockForDate(db, { fixedBlockId: seminar.id, exceptionDate: '2026-12-21', nowIso: nowNy });
    const afterCancel = computeCurrentGapBadge({
      nowIso: nowNy, timeZone: 'America/New_York', targetBedtime: '23:30',
      fixedBlocks: [seminar], exceptions: await listBlockExceptions(db),
    });
    expect(afterCancel.isUsable).toBe(true);
    expect(afterCancel.availableMinutes).toBe(795);

    await expect(cancelBlockForDate(db, { fixedBlockId: 999, exceptionDate: '2026-12-21', nowIso: nowNy })).rejects.toThrow('Fixed block not found');
    await expect(rescheduleBlockForDate(db, { fixedBlockId: seminar.id, exceptionDate: 'bad-date', delayMinutes: 30, nowIso: nowNy })).rejects.toThrow(RangeError);
  });
});
