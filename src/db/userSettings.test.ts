import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_SLEEP_ANCHORS, computeWakeWindowMinutes, evaluateSleepOpportunity, validateSleepAnchors,
} from '../engine/sleepAnchors';
import { createRaquoDatabase, type RaquoDatabase } from './database';
import { getUserSettings, saveSleepAnchors } from './userSettings';

const NOW = '2026-12-21T14:00:00.000Z';

describe('Sleep anchors validation, sleep opportunity, and user_settings persistence (US-01 T-01.1)', () => {
  let db: RaquoDatabase;
  beforeEach(() => {
    db = createRaquoDatabase(`raquo-sleep-${Math.random().toString(36).slice(2)}`, { indexedDB: new IDBFactory(), IDBKeyRange });
  });
  afterEach(async () => { db.close(); await db.delete(); });

  it('Scenario 1: persists prefilled defaults to singleton id=1 and preserves onboarding_completed across edits', async () => {
    const saved = await saveSleepAnchors(db, DEFAULT_SLEEP_ANCHORS, NOW);
    expect(saved.settings).toEqual({
      id: 1, target_bedtime: '23:30', anchor_wake_earliest: '07:00', anchor_wake_latest: '07:45',
      default_commute_mins: 25, onboarding_completed: 0, updated_at: NOW,
    });
    expect(saved.sleepOpportunity).toEqual({ minutes: 450, isShort: false, label: '7h 30m', note: null });
    expect(await db.user_settings.count()).toBe(1);

    await db.user_settings.update(1, { onboarding_completed: 1 });
    const later = '2026-12-21T15:00:00.000Z';
    const edited = await saveSleepAnchors(db, { ...DEFAULT_SLEEP_ANCHORS, target_bedtime: '23:00', default_commute_mins: 30 }, later);
    expect(edited.settings).toMatchObject({ id: 1, target_bedtime: '23:00', default_commute_mins: 30, onboarding_completed: 1, updated_at: later });
    expect(await db.user_settings.count()).toBe(1);
    expect((await getUserSettings(db)).target_bedtime).toBe('23:00');
  });

  it('Scenario 2: blocks invalid wake windows (<15m or >120m) without writing to DB and allows 15m/120m bounds', async () => {
    const reversed = { ...DEFAULT_SLEEP_ANCHORS, anchor_wake_earliest: '08:00', anchor_wake_latest: '07:30' };
    expect(validateSleepAnchors(reversed).wake_window).toBe('Latest wake time must be at least 15 minutes after earliest wake time');
    await expect(saveSleepAnchors(db, reversed, NOW)).rejects.toThrow('Latest wake time must be at least 15 minutes after earliest wake time');
    expect(await db.user_settings.count()).toBe(0);

    expect(validateSleepAnchors({ ...DEFAULT_SLEEP_ANCHORS, anchor_wake_earliest: '07:00', anchor_wake_latest: '07:14' }).wake_window)
      .toBe('Latest wake time must be at least 15 minutes after earliest wake time');
    expect(validateSleepAnchors({ ...DEFAULT_SLEEP_ANCHORS, anchor_wake_earliest: '07:00', anchor_wake_latest: '09:01' }).wake_window)
      .toBe('Wake window must be between 15 and 120 minutes');

    const minBound = await saveSleepAnchors(db, { ...DEFAULT_SLEEP_ANCHORS, anchor_wake_earliest: '07:00', anchor_wake_latest: '07:15' }, NOW);
    expect(computeWakeWindowMinutes(minBound.settings.anchor_wake_earliest, minBound.settings.anchor_wake_latest)).toBe(15);
    const maxBound = await saveSleepAnchors(db, { ...DEFAULT_SLEEP_ANCHORS, anchor_wake_earliest: '07:00', anchor_wake_latest: '09:00' }, NOW);
    expect(computeWakeWindowMinutes(maxBound.settings.anchor_wake_earliest, maxBound.settings.anchor_wake_latest)).toBe(120);
  });

  it('returns a calm non-blocking note without medical claims when sleep opportunity is under 6h and still saves', async () => {
    const shortDraft = { target_bedtime: '01:30', anchor_wake_earliest: '07:00', anchor_wake_latest: '07:45', default_commute_mins: 20 };
    expect(validateSleepAnchors(shortDraft)).toEqual({});
    const saved = await saveSleepAnchors(db, shortDraft, NOW);
    expect(saved.sleepOpportunity.minutes).toBe(330);
    expect(saved.sleepOpportunity.isShort).toBe(true);
    expect(saved.sleepOpportunity.label).toBe('5h 30m');
    expect(saved.sleepOpportunity.note).toContain('5h 30m');
    expect(saved.sleepOpportunity.note?.toLowerCase()).not.toMatch(/risk|disease|health|medical|insomnia|damage/);

    expect(evaluateSleepOpportunity('00:00', '06:00')).toEqual({ minutes: 360, isShort: false, label: '6h', note: null });
    expect(evaluateSleepOpportunity('00:01', '06:00').isShort).toBe(true);
  });

  it('rejects malformed HH:MM, invalid commute bounds, and non-UTC timestamps while accepting 0m and 180m commute', async () => {
    expect(validateSleepAnchors({ ...DEFAULT_SLEEP_ANCHORS, target_bedtime: '24:00' }).target_bedtime).toBeDefined();
    expect(validateSleepAnchors({ ...DEFAULT_SLEEP_ANCHORS, anchor_wake_earliest: '7:00' }).anchor_wake_earliest).toBeDefined();
    expect(validateSleepAnchors({ ...DEFAULT_SLEEP_ANCHORS, default_commute_mins: -1 }).default_commute_mins).toBeDefined();
    expect(validateSleepAnchors({ ...DEFAULT_SLEEP_ANCHORS, default_commute_mins: 181 }).default_commute_mins).toBeDefined();
    expect(validateSleepAnchors({ ...DEFAULT_SLEEP_ANCHORS, default_commute_mins: 15.5 }).default_commute_mins).toBeDefined();
    await expect(saveSleepAnchors(db, DEFAULT_SLEEP_ANCHORS, '2026-12-21T14:00:00+08:00')).rejects.toThrow(RangeError);

    const zeroCommute = await saveSleepAnchors(db, { ...DEFAULT_SLEEP_ANCHORS, default_commute_mins: 0 }, NOW);
    expect(zeroCommute.settings.default_commute_mins).toBe(0);
    const maxCommute = await saveSleepAnchors(db, { ...DEFAULT_SLEEP_ANCHORS, default_commute_mins: 180 }, NOW);
    expect(maxCommute.settings.default_commute_mins).toBe(180);
  });
});
