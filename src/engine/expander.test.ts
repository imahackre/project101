import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, describe, expect, it } from 'vitest';
import { createRaquoDatabase, type RaquoDatabase } from '../db/database';
import type { BlockException, FixedBlock } from '../db/types';
import { expandFixedBlocks72h, mergeBusyIntervals, ROLLING_HORIZON_MINUTES } from './expander';

const MANILA = 'Asia/Manila';
const NY = 'America/New_York';
const CREATED = '2026-12-20T00:00:00.000Z';

const mkBlock = (id: number, overrides: Partial<FixedBlock> = {}): FixedBlock => ({
  id, course_id: null, title: `Block ${id}`, block_type: 'class', day_of_week: 0,
  start_time: '10:00', end_time: '11:30', location_tag: 'campus', is_active: 1, ...overrides,
});

const mkEx = (id: number, fixed_block_id: number, overrides: Partial<BlockException> = {}): BlockException => ({
  id, fixed_block_id, exception_date: '2026-12-21', action: 'canceled',
  new_start_time: null, new_end_time: null, created_at: CREATED, ...overrides,
});

describe('deterministic rolling 72h fixed-block expander (T-03.4)', () => {
  let testDb: RaquoDatabase | null = null;
  afterEach(async () => {
    if (!testDb) return;
    testDb.close();
    await testDb.delete();
    testDb = null;
  });

  it('expands Dexie v1 fixed_blocks on Sunday 18:00 and merges overlapping/adjacent Monday blocks', async () => {
    testDb = createRaquoDatabase(`raquo-exp-${Math.random().toString(36).slice(2)}`, {
      indexedDB: new IDBFactory(), IDBKeyRange,
    });
    const seed = [
      { title: 'CS215', block_type: 'class' as const, start_time: '10:00', end_time: '11:30' },
      { title: 'Gym', block_type: 'workout' as const, start_time: '11:00', end_time: '12:00' },
      { title: 'Org Sync', block_type: 'org' as const, start_time: '12:00', end_time: '12:30' },
    ];
    const ids = await Promise.all(seed.map((s) => testDb!.fixed_blocks.add({
      course_id: null, day_of_week: 0, location_tag: 'campus', is_active: 1, ...s,
    })));
    const res = expandFixedBlocks72h({
      nowIso: '2026-12-20T10:00:00.000Z', timeZone: MANILA,
      fixedBlocks: await testDb.fixed_blocks.toArray(),
      exceptions: await testDb.block_exceptions.toArray(),
    });
    expect(res.windowEndMinute - res.windowStartMinute).toBe(ROLLING_HORIZON_MINUTES);
    expect(res.occurrences[0]).toMatchObject({
      fixedBlockId: ids[0], localDate: '2026-12-21', wasRescheduled: false,
      startIso: '2026-12-21T02:00:00.000Z', endIso: '2026-12-21T03:30:00.000Z',
    });
    expect(res.merged).toEqual([{
      startMinute: res.occurrences[0]!.startMinute, endMinute: res.occurrences[2]!.endMinute,
      startIso: '2026-12-21T02:00:00.000Z', endIso: '2026-12-21T04:30:00.000Z',
      sourceBlockIds: [...ids].sort((a, b) => a - b),
    }]);
  });

  it('skips inactive blocks and applies canceled and rescheduled exceptions to matching dates only', () => {
    const res = expandFixedBlocks72h({
      nowIso: '2026-12-20T10:00:00.000Z', timeZone: MANILA,
      fixedBlocks: [mkBlock(1, { is_active: 0 }), mkBlock(2, { start_time: '08:00', end_time: '09:00' }), mkBlock(3)],
      exceptions: [
        mkEx(1, 1, { action: 'rescheduled', new_start_time: '14:00', new_end_time: '15:00' }),
        mkEx(2, 2, { action: 'canceled', exception_date: '2026-12-21' }),
        mkEx(3, 3, { action: 'canceled', exception_date: '2026-12-28' }),
        mkEx(4, 3, { action: 'rescheduled', new_start_time: '13:00', new_end_time: '14:30' }),
      ],
    });
    expect(res.occurrences).toHaveLength(1);
    expect(res.occurrences[0]).toMatchObject({
      fixedBlockId: 3, wasRescheduled: true,
      startIso: '2026-12-21T05:00:00.000Z', endIso: '2026-12-21T06:30:00.000Z',
    });
  });

  it('enforces boundary exclusivity, clips in-progress/horizon blocks, and captures overnight spillover', () => {
    const res = expandFixedBlocks72h({
      nowIso: '2026-12-20T10:00:00.000Z', timeZone: MANILA, exceptions: [],
      fixedBlocks: [
        mkBlock(1, { day_of_week: 6, start_time: '17:00', end_time: '18:00' }),
        mkBlock(2, { day_of_week: 6, start_time: '17:30', end_time: '19:00' }),
        mkBlock(3, { day_of_week: 2, start_time: '17:30', end_time: '19:00' }),
        mkBlock(4, { day_of_week: 2, start_time: '18:00', end_time: '19:00' }),
      ],
    });
    expect(res.occurrences.map((o) => [o.fixedBlockId, o.startIso, o.endIso])).toEqual([
      [2, '2026-12-20T09:30:00.000Z', '2026-12-20T11:00:00.000Z'],
      [3, '2026-12-23T09:30:00.000Z', '2026-12-23T11:00:00.000Z'],
    ]);
    expect(res.merged.map((m) => [m.startIso, m.endIso])).toEqual([
      ['2026-12-20T10:00:00.000Z', '2026-12-20T11:00:00.000Z'],
      ['2026-12-23T09:30:00.000Z', '2026-12-23T10:00:00.000Z'],
    ]);
    const overnight = expandFixedBlocks72h({
      nowIso: '2026-12-19T16:30:00.000Z', timeZone: MANILA, exceptions: [],
      fixedBlocks: [mkBlock(5, { day_of_week: 5, start_time: '23:00', end_time: '01:30' })],
    });
    expect(overnight.occurrences[0]).toMatchObject({
      localDate: '2026-12-19', startIso: '2026-12-19T15:00:00.000Z', endIso: '2026-12-19T17:30:00.000Z',
    });
    expect(overnight.merged.map((m) => [m.startIso, m.endIso])).toEqual([
      ['2026-12-19T16:30:00.000Z', '2026-12-19T17:30:00.000Z'],
    ]);
  });

  it('handles spring-forward and fall-back DST windows accurately in America/New_York', () => {
    const spring = expandFixedBlocks72h({
      nowIso: '2026-03-07T23:00:00.000Z', timeZone: NY, exceptions: [],
      fixedBlocks: [
        mkBlock(1, { day_of_week: 6, start_time: '01:30', end_time: '03:30' }),
        mkBlock(2, { day_of_week: 6, start_time: '02:00', end_time: '03:00' }),
        mkBlock(3, { day_of_week: 1, start_time: '18:15', end_time: '18:45' }),
      ],
    });
    expect(spring.windowEndIso).toBe('2026-03-10T23:00:00.000Z');
    expect(spring.occurrences.map((o) => [o.fixedBlockId, o.endMinute - o.startMinute, o.startIso, o.endIso])).toEqual([
      [1, 60, '2026-03-08T06:30:00.000Z', '2026-03-08T07:30:00.000Z'],
      [3, 30, '2026-03-10T22:15:00.000Z', '2026-03-10T22:45:00.000Z'],
    ]);
    const fall = expandFixedBlocks72h({
      nowIso: '2026-10-31T22:00:00.000Z', timeZone: NY, exceptions: [],
      fixedBlocks: [
        mkBlock(1, { day_of_week: 6, start_time: '00:30', end_time: '02:30' }),
        mkBlock(2, { day_of_week: 1, start_time: '17:15', end_time: '18:00' }),
      ],
    });
    expect(fall.windowEndIso).toBe('2026-11-03T22:00:00.000Z');
    expect(fall.occurrences.map((o) => [o.fixedBlockId, o.endMinute - o.startMinute, o.startIso, o.endIso])).toEqual([
      [1, 180, '2026-11-01T04:30:00.000Z', '2026-11-01T07:30:00.000Z'],
    ]);
  });

  it('is deterministic across input ordering, leaves inputs unmutated, and validates arguments', () => {
    const blocks = [mkBlock(2, { start_time: '11:00', end_time: '12:00' }), mkBlock(1)];
    const exs = [mkEx(1, 1, { action: 'rescheduled', new_start_time: '09:00', new_end_time: '10:00' }), mkEx(2, 1)];
    const [snapB, snapE] = [structuredClone(blocks), structuredClone(exs)];
    const a = expandFixedBlocks72h({ nowIso: '2026-12-20T10:00:00.000Z', timeZone: MANILA, fixedBlocks: blocks, exceptions: exs });
    const b = expandFixedBlocks72h({ nowIso: '2026-12-20T10:00:00.000Z', timeZone: MANILA, fixedBlocks: [...blocks].reverse(), exceptions: [...exs].reverse() });
    expect(a).toEqual(b);
    expect([blocks, exs]).toEqual([snapB, snapE]);
    expect(mergeBusyIntervals([{ startMinute: 20, endMinute: 10 }, { startMinute: 10, endMinute: 10 }])).toEqual([]);
    for (const horizonMinutes of [0, -60, 1.5]) {
      expect(() => expandFixedBlocks72h({ nowIso: '2026-12-20T10:00:00.000Z', timeZone: MANILA, fixedBlocks: [], exceptions: [], horizonMinutes })).toThrow(RangeError);
    }
    expect(() => expandFixedBlocks72h({ nowIso: '2026-12-20T10:00:00+08:00', timeZone: MANILA, fixedBlocks: [], exceptions: [] })).toThrow(RangeError);
  });
});
