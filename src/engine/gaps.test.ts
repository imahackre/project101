import { describe, expect, it } from 'vitest';
import type { FixedBlock } from '../db/types';
import { buildTodayWindowTimeline, computeTodayFreeGaps, resolveBedtimeCutoffMinute } from './gaps';

function makeBlock(overrides: Partial<FixedBlock> & Pick<FixedBlock, 'id' | 'title' | 'day_of_week' | 'start_time' | 'end_time'>): FixedBlock {
  return {
    id: overrides.id,
    course_id: overrides.course_id ?? null,
    title: overrides.title,
    block_type: overrides.block_type ?? 'class',
    day_of_week: overrides.day_of_week,
    start_time: overrides.start_time,
    end_time: overrides.end_time,
    location_tag: overrides.location_tag ?? 'campus',
    is_active: overrides.is_active ?? 1,
  };
}

describe('buildTodayWindowTimeline', () => {
  it('interleaves free windows and scheduled blocks with plain-English context labels', () => {
    // 2026-12-22 is Tuesday (day_of_week = 1 in 0=Mon convention)
    const blocks: FixedBlock[] = [
      makeBlock({ id: 1, title: 'CS201 Lecture', day_of_week: 1, start_time: '14:00', end_time: '15:30', block_type: 'class', location_tag: 'campus' }),
      makeBlock({ id: 2, title: 'Robotics Club', day_of_week: 1, start_time: '17:00', end_time: '19:00', block_type: 'org', location_tag: 'campus' }),
    ];

    const today = computeTodayFreeGaps({
      nowIso: '2026-12-22T12:30:00.000Z',
      timeZone: 'UTC',
      targetBedtime: '23:00',
      fixedBlocks: blocks,
      exceptions: [],
    });

    const timeline = buildTodayWindowTimeline(today, '23:00');
    expect(timeline.map((item) => item.kind)).toEqual(['free', 'busy', 'free', 'busy', 'free']);

    expect(timeline[0]).toMatchObject({
      kind: 'free',
      isCurrent: true,
      label: 'Free now',
      contextLabel: 'Before CS201 Lecture',
      durationMinutes: 90,
    });
    expect(timeline[1]).toMatchObject({
      kind: 'busy',
      isCurrent: false,
      title: 'CS201 Lecture',
      blockTypeLabel: 'Lecture',
      locationLabel: 'Campus',
      durationMinutes: 90,
    });
    expect(timeline[2]).toMatchObject({
      kind: 'free',
      isCurrent: false,
      label: 'Free window',
      contextLabel: 'After CS201 Lecture · before Robotics Club',
      durationMinutes: 90,
    });
    expect(timeline[3]).toMatchObject({
      kind: 'busy',
      isCurrent: false,
      title: 'Robotics Club',
      blockTypeLabel: 'Org',
      durationMinutes: 120,
    });
    expect(timeline[4]).toMatchObject({
      kind: 'free',
      isCurrent: false,
      label: 'Free window',
      contextLabel: 'After Robotics Club · until bedtime',
      durationMinutes: 240,
    });
  });

  it('marks an ongoing class as current with remaining minutes and labels the following gap', () => {
    const blocks: FixedBlock[] = [
      makeBlock({ id: 1, title: 'CHEM101 Lab', day_of_week: 1, start_time: '14:00', end_time: '16:00', block_type: 'class', location_tag: 'campus' }),
    ];

    const today = computeTodayFreeGaps({
      nowIso: '2026-12-22T14:45:00.000Z',
      timeZone: 'UTC',
      targetBedtime: '23:00',
      fixedBlocks: blocks,
      exceptions: [],
    });

    const timeline = buildTodayWindowTimeline(today, '23:00');
    expect(timeline.map((item) => item.kind)).toEqual(['busy', 'free']);
    expect(timeline[0]).toMatchObject({
      kind: 'busy',
      isCurrent: true,
      title: 'CHEM101 Lab',
      blockTypeLabel: 'Lab',
      remainingMinutes: 75,
    });
    expect(timeline[1]).toMatchObject({
      kind: 'free',
      isCurrent: false,
      label: 'Free window',
      contextLabel: 'After CHEM101 Lab · until bedtime',
      durationMinutes: 420,
    });
  });

  it('describes an open schedule cleanly until bedtime when no classes remain', () => {
    const today = computeTodayFreeGaps({
      nowIso: '2026-12-22T18:00:00.000Z',
      timeZone: 'UTC',
      targetBedtime: '23:00',
      fixedBlocks: [],
      exceptions: [],
    });

    const timeline = buildTodayWindowTimeline(today, '23:00');
    expect(timeline).toHaveLength(1);
    expect(timeline[0]).toMatchObject({
      kind: 'free',
      isCurrent: true,
      label: 'Free now',
      contextLabel: 'Clear until 11:00 PM bedtime',
      durationMinutes: 300,
    });
  });

  it('still shows Free now when a short under-10m break precedes an upcoming class', () => {
    const blocks: FixedBlock[] = [
      makeBlock({ id: 1, title: 'CS201 Lecture', day_of_week: 1, start_time: '19:00', end_time: '20:30', block_type: 'class', location_tag: 'campus' }),
    ];

    const today = computeTodayFreeGaps({
      nowIso: '2026-12-22T18:55:00.000Z',
      timeZone: 'UTC',
      targetBedtime: '23:00',
      fixedBlocks: blocks,
      exceptions: [],
    });

    const timeline = buildTodayWindowTimeline(today, '23:00');
    expect(timeline.map((item) => item.kind)).toEqual(['free', 'busy', 'free']);
    expect(timeline[0]).toMatchObject({
      kind: 'free',
      isCurrent: true,
      label: 'Free now',
      contextLabel: 'Short break before CS201 Lecture',
      durationMinutes: 5,
    });
  });

  it('keeps pre-midnight bedtimes past bedtime after midnight until anchorWakeEarliest (or 06:00 default)', () => {
    const afterMidnight = computeTodayFreeGaps({
      nowIso: '2026-12-23T00:15:00.000Z',
      timeZone: 'UTC',
      targetBedtime: '23:30',
      anchorWakeEarliest: '07:00',
      fixedBlocks: [],
      exceptions: [],
    });
    expect(afterMidnight.gaps).toEqual([]);
    expect(afterMidnight.totalFreeMinutes).toBe(0);
    expect(afterMidnight.bedtimeCutoffMinute).toBeLessThan(afterMidnight.nowMinute);

    const beforeDefaultWake = computeTodayFreeGaps({
      nowIso: '2026-12-23T05:59:00.000Z',
      timeZone: 'UTC',
      targetBedtime: '23:30',
      fixedBlocks: [],
      exceptions: [],
    });
    expect(beforeDefaultWake.totalFreeMinutes).toBe(0);

    const atWakeAnchor = computeTodayFreeGaps({
      nowIso: '2026-12-23T07:00:00.000Z',
      timeZone: 'UTC',
      targetBedtime: '23:30',
      anchorWakeEarliest: '07:00',
      fixedBlocks: [],
      exceptions: [],
    });
    expect(atWakeAnchor.totalFreeMinutes).toBe(16 * 60 + 30);

    const postMidnightBed = resolveBedtimeCutoffMinute('2026-12-23T02:00:00.000Z', '01:00', 'UTC', '07:00');
    const nowMin = Math.floor(Date.parse('2026-12-23T02:00:00.000Z') / 60_000);
    expect(postMidnightBed).toBe(nowMin - 60);
  });
});
