import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRaquoDatabase, type RaquoDatabase } from './database';
import { createQuickTask } from './tasks';
import { getLatestTriageSession, listTriageSessions, recordTriageSession } from './triageSessions';
import type { FixedBlock } from './types';
import { computeCurrentGapBadge, filterTasksForCheckIn, NO_USABLE_GAP_LABEL } from '../engine/checkin';

const TZ = 'Asia/Manila';
const CS215: FixedBlock = {
  id: 1, course_id: null, title: 'CS215', block_type: 'class', day_of_week: 0,
  start_time: '10:00', end_time: '11:30', location_tag: 'campus', is_active: 1,
};

describe('check-in gap badge, triage_sessions logging, and task filter (US-06 T-06.1)', () => {
  let db: RaquoDatabase;
  beforeEach(() => {
    db = createRaquoDatabase(`raquo-ts-${Math.random().toString(36).slice(2)}`, {
      indexedDB: new IDBFactory(), IDBKeyRange,
    });
  });
  afterEach(async () => { db.close(); await db.delete(); });

  it('computes "45m free until CS215" at 09:15 and logs triage_sessions (Scenario 1)', async () => {
    const nowIso = '2026-12-21T01:15:00.000Z';
    const badge = computeCurrentGapBadge({
      nowIso, timeZone: TZ, targetBedtime: '23:30', fixedBlocks: [CS215], exceptions: [],
    });
    expect(badge).toEqual({
      availableMinutes: 45, effectiveMinutes: 45, isUsable: true, isManualOverride: false,
      label: '45m free until CS215', nextBlockTitle: 'CS215', reason: 'before_block',
    });

    const session = await recordTriageSession(db, {
      energy_level: 'medium', context_tag: 'campus', available_minutes: badge.effectiveMinutes,
    }, nowIso);
    expect(session).toMatchObject({ energy_level: 'medium', context_tag: 'campus', available_minutes: 45 });
    expect(await getLatestTriageSession(db)).toEqual(session);
    expect(await listTriageSessions(db)).toHaveLength(1);
  });

  it('shows "No usable gap" at 09:53 (7m before CS215) and restricts tasks to <= 10m (Scenario 2)', async () => {
    const nowIso = '2026-12-21T01:53:00.000Z';
    const badge = computeCurrentGapBadge({
      nowIso, timeZone: TZ, targetBedtime: '23:30', fixedBlocks: [CS215], exceptions: [],
    });
    expect(badge).toMatchObject({
      availableMinutes: 7, effectiveMinutes: 7, isUsable: false, label: NO_USABLE_GAP_LABEL, reason: 'before_block',
    });

    const study30 = await createQuickTask(db, { title: 'Read Ch 4', est_minutes: 30, context_tag: 'campus' }, nowIso);
    const errand10 = await createQuickTask(db, { title: 'Email advisor', domain: 'errand', est_minutes: 10, context_tag: 'any' }, nowIso);
    const tiny5 = await createQuickTask(db, { title: 'Sign form', domain: 'errand', est_minutes: 5, context_tag: 'campus' }, nowIso);
    const home5 = await createQuickTask(db, { title: 'Water plants', domain: 'errand', est_minutes: 5, context_tag: 'home' }, nowIso);

    const filtered = filterTasksForCheckIn([study30, errand10, tiny5, home5], {
      contextTag: 'campus', isUsableGap: badge.isUsable,
    });
    expect(filtered.map((t) => t.id)).toEqual([errand10.id, tiny5.id]);
  });

  it('handles until-bedtime fallback, in-block containment, and past-bedtime states', () => {
    const untilBed = computeCurrentGapBadge({
      nowIso: '2026-12-21T13:30:00.000Z', timeZone: TZ, targetBedtime: '23:30', fixedBlocks: [CS215], exceptions: [],
    });
    expect(untilBed).toMatchObject({
      effectiveMinutes: 120, isUsable: true, label: '120m free until bedtime', reason: 'until_bedtime',
    });

    const inClass = computeCurrentGapBadge({
      nowIso: '2026-12-21T02:15:00.000Z', timeZone: TZ, targetBedtime: '23:30', fixedBlocks: [CS215], exceptions: [],
    });
    expect(inClass).toMatchObject({ effectiveMinutes: 0, isUsable: false, label: NO_USABLE_GAP_LABEL, reason: 'in_block' });

    const pastBed = computeCurrentGapBadge({
      nowIso: '2026-12-21T15:45:00.000Z', timeZone: TZ, targetBedtime: '23:30', fixedBlocks: [CS215], exceptions: [],
    });
    expect(pastBed).toMatchObject({ effectiveMinutes: 0, isUsable: false, label: NO_USABLE_GAP_LABEL, reason: 'past_bedtime' });
  });

  it('supports manual override minutes and rejects invalid override or session bounds', async () => {
    const nowIso = '2026-12-21T01:15:00.000Z';
    expect(computeCurrentGapBadge({
      nowIso, timeZone: TZ, targetBedtime: '23:30', fixedBlocks: [CS215], exceptions: [], manualOverrideMinutes: 30,
    })).toMatchObject({
      availableMinutes: 45, effectiveMinutes: 30, isUsable: true, isManualOverride: true, label: '30m free (manual)', reason: 'manual',
    });
    expect(computeCurrentGapBadge({
      nowIso, timeZone: TZ, targetBedtime: '23:30', fixedBlocks: [CS215], exceptions: [], manualOverrideMinutes: 8,
    })).toMatchObject({ effectiveMinutes: 8, isUsable: false, label: NO_USABLE_GAP_LABEL, reason: 'manual' });

    for (const bad of [0, 601, 12.5]) {
      expect(() => computeCurrentGapBadge({
        nowIso, timeZone: TZ, targetBedtime: '23:30', fixedBlocks: [], exceptions: [], manualOverrideMinutes: bad,
      })).toThrow(RangeError);
    }
    await expect(recordTriageSession(db, { energy_level: 'low', context_tag: 'home', available_minutes: -1 }, nowIso)).rejects.toThrow(RangeError);
    await expect(recordTriageSession(db, { energy_level: 'low', context_tag: 'home', available_minutes: 1441 }, nowIso)).rejects.toThrow(RangeError);
  });
});
