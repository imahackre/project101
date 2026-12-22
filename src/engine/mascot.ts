import type { ContextTag, EnergyLevel } from '../db/types';
import type { GuardrailCardKind } from './guardrails';
import type { MovementCardKind } from './movement';

export type MascotMood =
  | 'sleepy'
  | 'curious'
  | 'focused'
  | 'steady'
  | 'cozy'
  | 'resting'
  | 'active'
  | 'celebrating';

export interface MascotSpeech {
  mood: MascotMood;
  headline: string;
  body: string;
}

export interface NowMascotInput {
  energy: EnergyLevel;
  contextTag: ContextTag;
  isUsableGap: boolean;
  cardCount: number;
  openTaskCount: number;
  snoozedCount: number;
  guardrailKind: GuardrailCardKind | null;
  movementKind: MovementCardKind | null;
  recentWin: boolean;
}

export function selectNowMascotState(input: NowMascotInput): MascotSpeech {
  if (input.recentWin) {
    return {
      mood: 'celebrating',
      headline: 'Nice steady progress',
      body: 'Every small block counts. Take a breath before picking your next move.',
    };
  }

  if (input.guardrailKind === 'nightly_reset') {
    return {
      mood: 'sleepy',
      headline: 'Time to wind down',
      body: 'Heavy study is paused ahead of bedtime so tomorrow starts rested.',
    };
  }

  if (input.guardrailKind === 'recovery_break') {
    return {
      mood: 'resting',
      headline: 'Recharge for a few minutes',
      body: 'You put in solid focus time. A short break keeps the next block sharp.',
    };
  }

  if (input.cardCount === 0) {
    if (input.openTaskCount === 0 && input.snoozedCount === 0) {
      return {
        mood: 'curious',
        headline: 'Clear desk, open window',
        body: 'Capture one study task or life errand whenever something comes to mind.',
      };
    }
    return {
      mood: 'cozy',
      headline: 'Nothing heavy fits right now',
      body: input.isUsableGap
        ? 'Try switching context or energy, or enjoy a quiet breather.'
        : 'Short window ahead—stick to a tiny step or take a quick breather.',
    };
  }

  if (input.energy === 'low') {
    if (input.movementKind === 'campus_walk') {
      return {
        mood: 'active',
        headline: 'Low battery? Try a quick walk',
        body: 'A 10-minute loop outside or one gentle starter sprint is plenty right now.',
      };
    }
    if (input.movementKind === 'home_workout') {
      return {
        mood: 'active',
        headline: 'Reset your momentum gently',
        body: 'You have room for a home movement reset or a light low-energy step.',
      };
    }
    return {
      mood: 'cozy',
      headline: 'Easy pace for low battery',
      body: 'Pick one tiny 2-minute entry step—starting small still moves things forward.',
    };
  }

  if (input.energy === 'high') {
    return {
      mood: 'focused',
      headline: 'Sharp window ready',
      body: input.contextTag === 'laptop'
        ? 'Great setup for deep work. Start with the top move and ignore the rest.'
        : 'High focus matches your top card—just one clear move at a time.',
    };
  }

  return {
    mood: 'steady',
    headline: 'One realistic move at a time',
    body: input.isUsableGap
      ? 'Swipe between your top picks and tap Start when one feels doable.'
      : 'Short gap ahead—keep it light with a quick check-off.',
  };
}

export function selectFocusMascotState(isPaused: boolean, isBlockComplete: boolean): MascotSpeech {
  if (isBlockComplete) {
    return {
      mood: 'celebrating',
      headline: 'Block time reached',
      body: 'Wrap up at a clean stopping point and log your progress.',
    };
  }
  if (isPaused) {
    return {
      mood: 'resting',
      headline: 'Timer paused',
      body: 'Take what you need—resume when ready or log partial progress anytime.',
    };
  }
  return {
    mood: 'focused',
    headline: 'In the zone',
    body: 'Just this one block. Everything else can wait until the ring finishes.',
  };
}

export const FORBIDDEN_GUILT_WORDS = [
  'overdue',
  'streak',
  'failed',
  'behind',
  'missed',
  'lazy',
  'hurry',
  'shame',
] as const;

export function isCalmAntiGuiltCopy(text: string): boolean {
  const lower = text.toLowerCase();
  return FORBIDDEN_GUILT_WORDS.every((word) => !lower.includes(word));
}
