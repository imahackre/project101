import { describe, expect, it } from 'vitest';
import {
  completeContextInCheckIn,
  createInitialAppFlow,
  formatContextSummary,
  formatEnergySummary,
  goBackToEnergyStep,
  reopenArrivalCheckIn,
  selectEnergyInCheckIn,
  selectFloatingNavTab,
  skipCheckInToWorkspace,
} from './appFlow';

describe('appFlow arrival check-in and full-screen picks state machine', () => {
  it('starts in the arrival check-in energy step and advances to full-screen picks in two taps', () => {
    const initial = createInitialAppFlow('medium', 'campus');
    expect(initial.stage).toBe('checkin');
    expect(initial.checkInStep).toBe('energy');
    expect(initial.hasCheckedInThisSession).toBe(false);

    const afterEnergy = selectEnergyInCheckIn(initial, 'low');
    expect(afterEnergy.stage).toBe('checkin');
    expect(afterEnergy.checkInStep).toBe('context');
    expect(afterEnergy.energy).toBe('low');
    expect(afterEnergy.hasCheckedInThisSession).toBe(false);

    const backToEnergy = goBackToEnergyStep(afterEnergy);
    expect(backToEnergy.checkInStep).toBe('energy');
    expect(backToEnergy.energy).toBe('low');

    const afterContext = completeContextInCheckIn(selectEnergyInCheckIn(backToEnergy, 'high'), 'laptop');
    expect(afterContext.stage).toBe('picks');
    expect(afterContext.activeTab).toBe('now');
    expect(afterContext.energy).toBe('high');
    expect(afterContext.contextTag).toBe('laptop');
    expect(afterContext.hasCheckedInThisSession).toBe(true);
  });

  it('requires energy and context check-in when returning to Picks after skipping on open', () => {
    const initial = createInitialAppFlow();
    const skipped = skipCheckInToWorkspace(initial);
    expect(skipped.stage).toBe('workspace');
    expect(skipped.activeTab).toBe('backlog');
    expect(skipped.hasCheckedInThisSession).toBe(false);

    const toSchedule = selectFloatingNavTab(skipped, 'schedule');
    expect(toSchedule.stage).toBe('workspace');
    expect(toSchedule.activeTab).toBe('schedule');

    // Going back to Picks before completing check-in re-opens the questions screen
    const tapPicksBeforeCheckIn = selectFloatingNavTab(toSchedule, 'now');
    expect(tapPicksBeforeCheckIn.stage).toBe('checkin');
    expect(tapPicksBeforeCheckIn.checkInStep).toBe('energy');
    expect(tapPicksBeforeCheckIn.hasCheckedInThisSession).toBe(false);

    // Once energy & context are selected, Picks opens and switching tabs no longer blocks Picks
    const checkedIn = completeContextInCheckIn(selectEnergyInCheckIn(tapPicksBeforeCheckIn, 'medium'), 'campus');
    expect(checkedIn.stage).toBe('picks');
    expect(checkedIn.hasCheckedInThisSession).toBe(true);

    const visitBacklog = selectFloatingNavTab(checkedIn, 'backlog');
    expect(visitBacklog.stage).toBe('workspace');
    const backToPicks = selectFloatingNavTab(visitBacklog, 'now');
    expect(backToPicks.stage).toBe('picks');
    expect(backToPicks.activeTab).toBe('now');

    const reCheckIn = reopenArrivalCheckIn(backToPicks);
    expect(reCheckIn.stage).toBe('checkin');
    expect(reCheckIn.checkInStep).toBe('energy');
  });

  it('formats natural human-friendly energy and context summaries', () => {
    expect(formatEnergySummary('low')).toBe('Running low');
    expect(formatEnergySummary('medium')).toBe('Steady');
    expect(formatEnergySummary('high')).toBe('Locked in');
    expect(formatContextSummary('campus')).toBe('On campus');
    expect(formatContextSummary('home')).toBe('At home');
    expect(formatContextSummary('phone')).toBe('Phone only');
    expect(formatContextSummary('laptop')).toBe('With laptop');
  });
});
