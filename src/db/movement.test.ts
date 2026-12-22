import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { buildGuardedNowDeck, computeContinuousHighFocusMinutes } from '../engine/guardrails';
import { RaquoDatabase } from './database';
import { listTodayTaskEvents } from './guardrails';
import { completeMovementReset, dismissMovementResetForToday, undoMovementEvent } from './movement';
import { createQuickTask, listEligibleOpenTasks } from './tasks';

const TZ = 'America/Los_Angeles';
const dbs: RaquoDatabase[] = [];
function openTestDb(label: string): RaquoDatabase {
  const instance = new RaquoDatabase(`RaquoMovementTest_${label}_${Date.now()}_${Math.random().toString(36).slice(2)}`);
  dbs.push(instance);
  return instance;
}

afterEach(async () => {
  while (dbs.length > 0) {
    const instance = dbs.pop();
    if (instance) { instance.close(); await instance.delete(); }
  }
});

describe('Context-aware movement reset cards (US-09 T-09.1)', () => {
  it('injects 10m Campus Walk (gap>=15) or 35m Home Workout (gap>=40) only when energy is low and caps deck at 3', async () => {
    const db = openTestDb('thresholds');
    const nowIso = '2026-12-22T20:00:00.000Z'; // 12:00 PST
    await createQuickTask(db, { title: 'Flashcards', energy_level: 'low', context_tag: 'any', est_minutes: 10 }, nowIso);
    await createQuickTask(db, { title: 'Email TA', domain: 'errand', energy_level: 'low', context_tag: 'any', est_minutes: 10 }, nowIso);
    await createQuickTask(db, { title: 'Organize notes', energy_level: 'low', context_tag: 'any', est_minutes: 10 }, nowIso);
    const tasks = await listEligibleOpenTasks(db, nowIso);

    const campusOk = buildGuardedNowDeck({ tasks, events: [], nowIso, timeZone: TZ, targetBedtime: '23:30', energy: 'low', contextTag: 'campus', availableMinutes: 15 });
    expect(campusOk.movementCard).toMatchObject({ kind: 'campus_walk', title: '10m Campus Walk', suggestedMinutes: 10 });
    expect(campusOk.taskCards).toHaveLength(2);

    const campusShort = buildGuardedNowDeck({ tasks, events: [], nowIso, timeZone: TZ, targetBedtime: '23:30', energy: 'low', contextTag: 'campus', availableMinutes: 14 });
    expect(campusShort.movementCard).toBeNull();
    expect(campusShort.taskCards).toHaveLength(3);

    const homeOk = buildGuardedNowDeck({ tasks, events: [], nowIso, timeZone: TZ, targetBedtime: '23:30', energy: 'low', contextTag: 'home', availableMinutes: 40 });
    expect(homeOk.movementCard).toMatchObject({ kind: 'home_workout', title: '35m Home Workout', suggestedMinutes: 35 });

    const homeShort = buildGuardedNowDeck({ tasks, events: [], nowIso, timeZone: TZ, targetBedtime: '23:30', energy: 'low', contextTag: 'home', availableMinutes: 39 });
    expect(homeShort.movementCard).toBeNull();

    const medEnergy = buildGuardedNowDeck({ tasks, events: [], nowIso, timeZone: TZ, targetBedtime: '23:30', energy: 'medium', contextTag: 'campus', availableMinutes: 30 });
    expect(medEnergy.movementCard).toBeNull();

    const laptopCtx = buildGuardedNowDeck({ tasks, events: [], nowIso, timeZone: TZ, targetBedtime: '23:30', energy: 'low', contextTag: 'laptop', availableMinutes: 45 });
    expect(laptopCtx.movementCard).toBeNull();
  });

  it('logs completed movement events, hides card for rest of local day, resets next day, and suppresses during bedtime', async () => {
    const db = openTestDb('complete');
    const middayIso = '2026-12-22T20:00:00.000Z'; // 12:00 PST Dec 22
    const completed = await completeMovementReset(db, { minutes: 10, nowIso: middayIso });
    expect(completed.event).toMatchObject({ event_category: 'movement', action: 'completed', minutes_logged: 10, task_id: null });

    const sameEveningIso = '2026-12-23T05:00:00.000Z'; // 21:00 PST Dec 22 (still same local calendar day)
    const todayEvents = await listTodayTaskEvents(db, sameEveningIso, TZ);
    const hidden = buildGuardedNowDeck({ tasks: [], events: todayEvents, nowIso: sameEveningIso, timeZone: TZ, targetBedtime: '23:30', energy: 'low', contextTag: 'campus', availableMinutes: 25 });
    expect(hidden.movementCard).toBeNull();

    const nextDayIso = '2026-12-23T18:00:00.000Z'; // 10:00 PST Dec 23
    const nextDayEvents = await listTodayTaskEvents(db, nextDayIso, TZ);
    const reenabled = buildGuardedNowDeck({ tasks: [], events: nextDayEvents, nowIso: nextDayIso, timeZone: TZ, targetBedtime: '23:30', energy: 'low', contextTag: 'campus', availableMinutes: 25 });
    expect(reenabled.movementCard?.kind).toBe('campus_walk');

    const bedtimeIso = '2026-12-24T06:45:00.000Z'; // 22:45 PST Dec 23 (within 60m of 23:30)
    const bedtimeDeck = buildGuardedNowDeck({ tasks: [], events: [], nowIso: bedtimeIso, timeZone: TZ, targetBedtime: '23:30', energy: 'low', contextTag: 'home', availableMinutes: 45 });
    expect(bedtimeDeck.guardrailCard?.kind).toBe('nightly_reset');
    expect(bedtimeDeck.movementCard).toBeNull();
  });

  it('hides movement cards for the rest of today on Not today without affecting study/errand cards or focus fatigue, and supports undo', async () => {
    const db = openTestDb('dismiss');
    const nowIso = '2026-12-22T20:00:00.000Z';
    const highStudy = await createQuickTask(db, { title: 'Algorithms Proof', energy_level: 'high', domain: 'study', est_minutes: 30 }, nowIso);
    const errand = await createQuickTask(db, { title: 'Pick up ID', energy_level: 'low', domain: 'errand', est_minutes: 15 }, nowIso);
    const lowStudy = await createQuickTask(db, { title: 'Skim slides', energy_level: 'low', domain: 'study', est_minutes: 15 }, nowIso);
    await db.task_events.add({ session_id: null, task_id: highStudy.id, event_category: 'task', action: 'partial', minutes_logged: 30, created_at: '2026-12-22T19:55:00.000Z' });

    const dismissed = await dismissMovementResetForToday(db, { nowIso });
    expect(dismissed.event).toMatchObject({ event_category: 'movement', action: 'snoozed', minutes_logged: 0 });

    const tasks = await listEligibleOpenTasks(db, nowIso);
    const events = await listTodayTaskEvents(db, nowIso, TZ);
    const deck = buildGuardedNowDeck({ tasks, events, nowIso, timeZone: TZ, targetBedtime: '23:30', energy: 'low', contextTag: 'campus', availableMinutes: 30 });
    expect(deck.movementCard).toBeNull();
    expect(deck.taskCards.map((c) => c.task.id)).toEqual(expect.arrayContaining([errand.id, lowStudy.id, highStudy.id]));
    expect(computeContinuousHighFocusMinutes({ events, tasks, nowIso, timeZone: TZ })).toBe(30);

    await undoMovementEvent(db, dismissed.undo);
    const afterUndo = buildGuardedNowDeck({ tasks, events: await listTodayTaskEvents(db, nowIso, TZ), nowIso, timeZone: TZ, targetBedtime: '23:30', energy: 'low', contextTag: 'campus', availableMinutes: 30 });
    expect(afterUndo.movementCard?.kind).toBe('campus_walk');
  });
});
