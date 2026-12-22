import { describe, expect, it } from 'vitest';
import type { Course, Task } from '../db/types';
import {
  MAX_NOW_CARDS,
  computeDomainBonus,
  computeEnergyMatch,
  computeTaskUrgency,
  computeTimeFit,
  computeUrgency,
  isContextCompatible,
  rankNowCards,
} from './triage';

const NOW = '2026-12-21T08:00:00.000Z';

function makeTask(id: number, overrides: Partial<Task> = {}): Task {
  return {
    id,
    parent_goal_id: null,
    session_index: null,
    course_id: null,
    domain: 'study',
    title: `Task ${id}`,
    first_tiny_step: 'Open the file',
    due_at: '2026-12-22T08:00:00.000Z',
    target_date: null,
    est_minutes: 30,
    remaining_minutes: 30,
    actual_minutes: 0,
    energy_level: 'medium',
    context_tag: 'laptop',
    priority_weight: 'medium',
    is_heavy: 0,
    status: 'open',
    snoozed_until: null,
    created_at: '2026-12-20T08:00:00.000Z',
    completed_at: null,
    ...overrides,
  };
}

function makeCourse(id: number, ema: number): Course {
  return { id, code: `CS${id}`, name: `Course ${id}`, color_hex: '#3b82f6', ema_time_multiplier: ema, created_at: NOW };
}

describe('triage scoring helpers (US-07)', () => {
  it('computes urgency, clamping past-due tasks to 1.0 and null due dates to 0.2', () => {
    expect(computeUrgency(null, NOW)).toBe(0.2);
    expect(computeUrgency('2026-12-20T08:00:00.000Z', NOW)).toBe(1.0);
    expect(computeUrgency('2026-12-22T08:00:00.000Z', NOW)).toBeCloseTo(0.5, 6);
  });

  it('computes energy match, min/max time fit, and domain routing bonus', () => {
    expect(computeEnergyMatch('high', 'high')).toBe(1.0);
    expect(computeEnergyMatch('low', 'high')).toBe(0.6);
    expect(computeEnergyMatch('high', 'low')).toBe(0.2);
    expect(computeTimeFit(90, 40)).toBeCloseTo(40 / 90, 6);
    expect(computeTimeFit(40, 40)).toBe(1.0);
    expect(computeTimeFit(20, 0)).toBe(0);
    expect(computeDomainBonus('study', 'high', 'laptop')).toBe(0);
    expect(computeDomainBonus('errand', 'high', 'laptop')).toBe(-0.15);
    expect(computeDomainBonus('errand', 'low', 'laptop')).toBe(0.08);
    expect(computeDomainBonus('errand', 'medium', 'phone')).toBe(0.08);
  });
});

describe('rankNowCards (US-07)', () => {
  it('Scenario 1: returns top 3 of 6 laptop tasks in a 40m gap and scores 90m time fit as 40/90', () => {
    const tasks = [
      makeTask(1, { remaining_minutes: 40, priority_weight: 'high', due_at: '2026-12-21T14:00:00.000Z' }),
      makeTask(2, { remaining_minutes: 90, priority_weight: 'high', due_at: '2026-12-21T10:00:00.000Z' }),
      makeTask(3, { remaining_minutes: 35, priority_weight: 'high', due_at: '2026-12-21T18:00:00.000Z' }),
      makeTask(4, { remaining_minutes: 25, priority_weight: 'low', due_at: '2026-12-25T08:00:00.000Z' }),
      makeTask(5, { remaining_minutes: 60, priority_weight: 'low', due_at: null }),
      makeTask(6, { remaining_minutes: 15, priority_weight: 'low', due_at: '2026-12-28T08:00:00.000Z' }),
    ];
    const snapshot = structuredClone(tasks);

    const cards = rankNowCards({ tasks, nowIso: NOW, energy: 'medium', contextTag: 'laptop', availableMinutes: 40 });
    expect(cards).toHaveLength(MAX_NOW_CARDS);
    expect(cards.map((c) => c.task.id)).toEqual([1, 2, 3]);
    expect(cards[0]?.score.timeFit).toBe(1.0);
    expect(cards[1]?.score.timeFit).toBeCloseTo(40 / 90, 6);
    expect(cards[1]?.starterSprintLabel).toBe('20m Starter Sprint');
    expect(tasks).toEqual(snapshot);
  });

  it('Scenario 2: returns empty array when no tasks match phone context', () => {
    const tasks = [makeTask(1, { context_tag: 'laptop' }), makeTask(2, { context_tag: 'campus' })];
    const cards = rankNowCards({ tasks, nowIso: NOW, energy: 'medium', contextTag: 'phone', availableMinutes: 40 });
    expect(cards).toEqual([]);
  });

  it('hard-filters non-open, future-snoozed, >10m in unusable gaps, and duplicate parent goal sessions', () => {
    const tasks = [
      makeTask(1, { status: 'done', remaining_minutes: 5 }),
      makeTask(2, { status: 'archived', remaining_minutes: 5 }),
      makeTask(3, { snoozed_until: '2026-12-21T09:00:00.000Z', remaining_minutes: 5 }),
      makeTask(4, { snoozed_until: '2026-12-21T07:30:00.000Z', remaining_minutes: 8 }),
      makeTask(5, { parent_goal_id: 99, session_index: 2, remaining_minutes: 8 }),
      makeTask(6, { parent_goal_id: 99, session_index: 1, remaining_minutes: 8 }),
      makeTask(7, { remaining_minutes: 15 }),
    ];
    const cards = rankNowCards({ tasks, nowIso: NOW, energy: 'medium', contextTag: 'laptop', availableMinutes: 7 });
    expect(cards.map((c) => c.task.id).sort((a, b) => a - b)).toEqual([4, 6]);
    expect(cards.every((c) => !c.isStarterSprint)).toBe(true);
  });

  it('wraps heavy tasks as 15m Starter Sprint and applies course EMA multiplier to detect overflow', () => {
    const courses = [makeCourse(10, 1.5)];
    const tasks = [
      makeTask(1, { is_heavy: 1, remaining_minutes: 25, priority_weight: 'high' }),
      makeTask(2, { course_id: 10, remaining_minutes: 30, priority_weight: 'high' }),
    ];
    const cards = rankNowCards({
      tasks, courses, nowIso: NOW, energy: 'medium', contextTag: 'laptop', availableMinutes: 40,
    });
    const heavy = cards.find((c) => c.task.id === 1);
    const calibrated = cards.find((c) => c.task.id === 2);
    expect(heavy?.isStarterSprint).toBe(true);
    expect(heavy?.starterSprintLabel).toBe('15m Starter Sprint');
    expect(calibrated?.calibratedRemainingMinutes).toBe(45);
    expect(calibrated?.isStarterSprint).toBe(true);
    expect(calibrated?.starterSprintLabel).toBe('20m Starter Sprint');
  });

  it('matches laptop/phone tasks on campus or at home while keeping phone-only and campus/home boundaries strict', () => {
    expect(isContextCompatible('laptop', 'campus')).toBe(true);
    expect(isContextCompatible('phone', 'campus')).toBe(true);
    expect(isContextCompatible('home', 'campus')).toBe(false);

    expect(isContextCompatible('laptop', 'home')).toBe(true);
    expect(isContextCompatible('phone', 'home')).toBe(true);
    expect(isContextCompatible('campus', 'home')).toBe(false);

    expect(isContextCompatible('phone', 'laptop')).toBe(true);
    expect(isContextCompatible('campus', 'laptop')).toBe(false);
    expect(isContextCompatible('home', 'laptop')).toBe(false);

    expect(isContextCompatible('laptop', 'phone')).toBe(false);
    expect(isContextCompatible('campus', 'phone')).toBe(false);
    expect(isContextCompatible('home', 'phone')).toBe(false);
    expect(isContextCompatible('any', 'phone')).toBe(true);

    const tasks = [
      makeTask(1, { context_tag: 'campus' }),
      makeTask(2, { context_tag: 'laptop' }),
      makeTask(3, { context_tag: 'phone' }),
      makeTask(4, { context_tag: 'home' }),
    ];
    const campusCards = rankNowCards({ tasks, nowIso: NOW, energy: 'medium', contextTag: 'campus', availableMinutes: 40 });
    expect(campusCards.map((c) => c.task.id)).toEqual([1, 2, 3]);
    expect(campusCards.some((c) => c.task.id === 4)).toBe(false);

    const homeCards = rankNowCards({ tasks, nowIso: NOW, energy: 'medium', contextTag: 'home', availableMinutes: 40 });
    expect(homeCards.map((c) => c.task.id)).toEqual([4, 2, 3]);
    expect(homeCards.some((c) => c.task.id === 1)).toBe(false);
  });

  it('elevates spaced goal sessions targeted for today and gently paces future-dated sessions behind today work', () => {
    const dueNextWeek = '2026-12-28T23:59:00.000Z';
    const dueIn5Days = '2026-12-26T08:00:00.000Z';

    const todayGoalSession = makeTask(1, {
      parent_goal_id: 7, session_index: 1, context_tag: 'any',
      due_at: dueNextWeek, target_date: '2026-12-21',
    });
    const standaloneLater = makeTask(2, {
      context_tag: 'any', due_at: dueIn5Days, target_date: null,
    });
    const futureGoalSession = makeTask(3, {
      parent_goal_id: 8, session_index: 2, context_tag: 'any',
      due_at: dueNextWeek, target_date: '2026-12-23',
    });

    expect(computeTaskUrgency(todayGoalSession, NOW, 'UTC')).toBeGreaterThan(computeTaskUrgency(standaloneLater, NOW, 'UTC'));
    expect(computeTaskUrgency(futureGoalSession, NOW, 'UTC')).toBeLessThan(computeTaskUrgency(standaloneLater, NOW, 'UTC'));

    const ranked = rankNowCards({
      tasks: [futureGoalSession, standaloneLater, todayGoalSession],
      nowIso: NOW, timeZone: 'UTC', energy: 'medium', contextTag: 'campus', availableMinutes: 40,
    });
    expect(ranked.map((c) => c.task.id)).toEqual([1, 2, 3]);

    // When no other tasks compete, future-dated session still surfaces cleanly
    const onlyFuture = rankNowCards({
      tasks: [futureGoalSession], nowIso: NOW, timeZone: 'UTC', energy: 'medium', contextTag: 'campus', availableMinutes: 40,
    });
    expect(onlyFuture.map((c) => c.task.id)).toEqual([3]);
  });
});
