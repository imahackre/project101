import { describe, expect, it } from 'vitest';
import {
  isCalmAntiGuiltCopy,
  selectFocusMascotState,
  selectNowMascotState,
  type NowMascotInput,
} from './mascot';

const BASE_INPUT: NowMascotInput = {
  energy: 'medium',
  contextTag: 'campus',
  isUsableGap: true,
  cardCount: 2,
  openTaskCount: 3,
  snoozedCount: 0,
  guardrailKind: null,
  movementKind: null,
  recentWin: false,
};

describe('Raquo mascot mood and anti-guilt speech engine', () => {
  it('prioritizes celebrating mood after a recent win', () => {
    const res = selectNowMascotState({ ...BASE_INPUT, recentWin: true });
    expect(res.mood).toBe('celebrating');
    expect(isCalmAntiGuiltCopy(`${res.headline} ${res.body}`)).toBe(true);
  });

  it('prioritizes bedtime guardrail with sleepy mood', () => {
    const res = selectNowMascotState({ ...BASE_INPUT, guardrailKind: 'nightly_reset', energy: 'high' });
    expect(res.mood).toBe('sleepy');
    expect(isCalmAntiGuiltCopy(`${res.headline} ${res.body}`)).toBe(true);
  });

  it('prioritizes recovery break guardrail with resting mood', () => {
    const res = selectNowMascotState({ ...BASE_INPUT, guardrailKind: 'recovery_break', energy: 'high' });
    expect(res.mood).toBe('resting');
    expect(isCalmAntiGuiltCopy(`${res.headline} ${res.body}`)).toBe(true);
  });

  it('selects active mood for low battery when movement card is offered', () => {
    const walk = selectNowMascotState({ ...BASE_INPUT, energy: 'low', movementKind: 'campus_walk' });
    expect(walk.mood).toBe('active');
    const workout = selectNowMascotState({ ...BASE_INPUT, energy: 'low', movementKind: 'home_workout' });
    expect(workout.mood).toBe('active');
  });

  it('selects focused, steady, and cozy moods across energy levels', () => {
    expect(selectNowMascotState({ ...BASE_INPUT, energy: 'high' }).mood).toBe('focused');
    expect(selectNowMascotState({ ...BASE_INPUT, energy: 'medium' }).mood).toBe('steady');
    expect(selectNowMascotState({ ...BASE_INPUT, energy: 'low' }).mood).toBe('cozy');
  });

  it('selects curious mood when deck and backlog are completely empty', () => {
    const res = selectNowMascotState({ ...BASE_INPUT, cardCount: 0, openTaskCount: 0, snoozedCount: 0 });
    expect(res.mood).toBe('curious');
    expect(isCalmAntiGuiltCopy(`${res.headline} ${res.body}`)).toBe(true);
  });

  it('covers active, paused, and complete focus timer states without guilt language', () => {
    const states = [
      selectFocusMascotState(false, false),
      selectFocusMascotState(true, false),
      selectFocusMascotState(false, true),
    ];
    expect(states.map((s) => s.mood)).toEqual(['focused', 'resting', 'celebrating']);
    for (const state of states) {
      expect(isCalmAntiGuiltCopy(`${state.headline} ${state.body}`)).toBe(true);
    }
  });
});
