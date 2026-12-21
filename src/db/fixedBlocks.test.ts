import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRaquoDatabase, type RaquoDatabase } from './database';
import {
  findOverlappingFixedBlocks, listFixedBlocks, OVERLAP_NOTICE, removeFixedBlock,
  saveFixedBlock, toggleFixedBlockActive, validateFixedBlockDraft, type FixedBlockDraft,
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
});
