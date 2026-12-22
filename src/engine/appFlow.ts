import type { ContextTag, EnergyLevel } from '../db/types';
import type { AppTab } from './views';

export type ArrivalStage = 'checkin' | 'picks' | 'workspace';
export type CheckInStep = 'energy' | 'context';

export interface AppFlowState {
  stage: ArrivalStage;
  checkInStep: CheckInStep;
  activeTab: AppTab;
  energy: EnergyLevel;
  contextTag: ContextTag;
  hasCheckedInThisSession: boolean;
}

export function createInitialAppFlow(
  initialEnergy: EnergyLevel = 'medium',
  initialContext: ContextTag = 'campus',
): AppFlowState {
  return {
    stage: 'checkin',
    checkInStep: 'energy',
    activeTab: 'now',
    energy: initialEnergy,
    contextTag: initialContext,
    hasCheckedInThisSession: false,
  };
}

/** Step 1 of arrival check-in: 1-tap energy selection immediately advances to context question. */
export function selectEnergyInCheckIn(state: AppFlowState, energy: EnergyLevel): AppFlowState {
  return {
    ...state,
    energy,
    stage: 'checkin',
    checkInStep: 'context',
  };
}

/** Allows going back from the context question to tweak energy. */
export function goBackToEnergyStep(state: AppFlowState): AppFlowState {
  return {
    ...state,
    stage: 'checkin',
    checkInStep: 'energy',
  };
}

/** Step 2 of arrival check-in: 1-tap context selection unlocks and opens full-screen top 3 picks. */
export function completeContextInCheckIn(state: AppFlowState, contextTag: ContextTag): AppFlowState {
  return {
    ...state,
    contextTag,
    stage: 'picks',
    checkInStep: 'energy',
    activeTab: 'now',
    hasCheckedInThisSession: true,
  };
}

/** Skips arrival questions and lands on the rest of the app (Backlog by default) rather than the top 3 picks. */
export function skipCheckInToWorkspace(
  state: AppFlowState,
  targetTab: Exclude<AppTab, 'now'> = 'backlog',
): AppFlowState {
  return {
    ...state,
    stage: 'workspace',
    checkInStep: 'energy',
    activeTab: targetTab,
  };
}

/**
 * Navigates via the 3-item floating pill dock (Picks, Backlog, Schedule).
 * If the user skipped the arrival questions on open and taps Picks, re-prompts
 * for energy and context first so Raquo knows what to suggest.
 */
export function selectFloatingNavTab(state: AppFlowState, tab: AppTab): AppFlowState {
  if (tab === 'now') {
    if (!state.hasCheckedInThisSession) {
      return {
        ...state,
        stage: 'checkin',
        checkInStep: 'energy',
        activeTab: 'now',
      };
    }
    return {
      ...state,
      stage: 'picks',
      activeTab: 'now',
    };
  }
  return {
    ...state,
    stage: 'workspace',
    activeTab: tab,
  };
}

/** Lets the student re-run the quick 2-question check-in anytime. */
export function reopenArrivalCheckIn(state: AppFlowState): AppFlowState {
  return {
    ...state,
    stage: 'checkin',
    checkInStep: 'energy',
  };
}

export function formatEnergySummary(energy: EnergyLevel): string {
  if (energy === 'low') return 'Running low';
  if (energy === 'high') return 'Locked in';
  return 'Steady';
}

export function formatContextSummary(contextTag: ContextTag): string {
  if (contextTag === 'home') return 'At home';
  if (contextTag === 'phone') return 'Phone only';
  if (contextTag === 'laptop') return 'With laptop';
  if (contextTag === 'any') return 'Anywhere';
  return 'On campus';
}
