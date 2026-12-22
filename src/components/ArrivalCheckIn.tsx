import type { ReactNode } from 'react';
import {
  ArrowLeft, ArrowRight, BatteryLow, Building2, Home, Laptop, Settings, Smartphone, Sun, Zap,
} from 'lucide-react';
import type { ContextTag, EnergyLevel } from '../db/types';
import type { CheckInStep } from '../engine/appFlow';
import type { GapBadgeState } from '../engine/checkin';
import type { MascotMood } from '../engine/mascot';
import { RaquoBrandMark, RaquoMascot } from './RaquoMascot';

interface EnergyChoice {
  value: EnergyLevel;
  title: string;
  subtitle: string;
  tone: 'low' | 'medium' | 'high';
  icon: ReactNode;
}

interface ContextChoice {
  value: ContextTag;
  title: string;
  subtitle: string;
  icon: ReactNode;
}

const ENERGY_CHOICES: readonly EnergyChoice[] = [
  {
    value: 'low',
    title: 'Running low',
    subtitle: 'Tired or foggy — keep it gentle and quick.',
    tone: 'low',
    icon: <BatteryLow size={22} aria-hidden="true" />,
  },
  {
    value: 'medium',
    title: 'Steady',
    subtitle: 'Normal pace — ready for a realistic block.',
    tone: 'medium',
    icon: <Sun size={22} aria-hidden="true" />,
  },
  {
    value: 'high',
    title: 'Locked in',
    subtitle: 'Sharp focus — bring on the deep work.',
    tone: 'high',
    icon: <Zap size={22} aria-hidden="true" />,
  },
];

const CONTEXT_CHOICES: readonly ContextChoice[] = [
  {
    value: 'campus',
    title: 'On campus',
    subtitle: 'Library, hall, or between classes',
    icon: <Building2 size={21} aria-hidden="true" />,
  },
  {
    value: 'home',
    title: 'At home',
    subtitle: 'Desk, room, or quiet spot',
    icon: <Home size={21} aria-hidden="true" />,
  },
  {
    value: 'phone',
    title: 'Phone only',
    subtitle: 'Commuting or away from a desk',
    icon: <Smartphone size={21} aria-hidden="true" />,
  },
  {
    value: 'laptop',
    title: 'With my laptop',
    subtitle: 'Ready to type, read, or code',
    icon: <Laptop size={21} aria-hidden="true" />,
  },
];

interface ArrivalCheckInProps {
  step: CheckInStep;
  selectedEnergy: EnergyLevel;
  selectedContext: ContextTag;
  gapBadge: GapBadgeState;
  onSelectEnergy: (energy: EnergyLevel) => void;
  onSelectContext: (context: ContextTag) => void;
  onBackToEnergy: () => void;
  onSkip: () => void;
  onOpenSettings: () => void;
}

function resolveMascotMood(step: CheckInStep, energy: EnergyLevel): MascotMood {
  if (step === 'energy') return 'curious';
  if (energy === 'low') return 'cozy';
  if (energy === 'high') return 'focused';
  return 'steady';
}

export function ArrivalCheckIn({
  step,
  selectedEnergy,
  selectedContext,
  gapBadge,
  onSelectEnergy,
  onSelectContext,
  onBackToEnergy,
  onSkip,
  onOpenSettings,
}: ArrivalCheckInProps) {
  const mood = resolveMascotMood(step, selectedEnergy);

  return (
    <div className="arrival-shell">
      <header className="arrival-top-bar">
        <div className="brand-lockup static-brand">
          <RaquoBrandMark size={32} />
          <span className="brand-wordmark">Raquo</span>
        </div>

        <div className="arrival-top-actions">
          <button
            type="button"
            className="arrival-skip-top"
            onClick={onSkip}
          >
            <span>Skip</span>
            <ArrowRight size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="top-icon-btn"
            aria-label="Settings"
            title="Settings"
            onClick={onOpenSettings}
          >
            <Settings size={20} aria-hidden="true" />
          </button>
        </div>
      </header>

      <main className="arrival-stage" aria-label="Quick energy and context check-in">
        <div className="arrival-content">
          <div className="arrival-progress" aria-label={step === 'energy' ? 'Step 1 of 2' : 'Step 2 of 2'}>
            <span className="arrival-progress-seg active" />
            <span className={`arrival-progress-seg${step === 'context' ? ' active' : ''}`} />
          </div>

          <div key={step} className="arrival-step-stage">
            <div className="arrival-prompt-header">
              <RaquoMascot mood={mood} size="md" />
              <div className="arrival-prompt-copy">
                <p className="arrival-gap-note tabular-nums">{gapBadge.label}</p>
                {step === 'energy' ? (
                  <>
                    <h1 className="arrival-question">How&apos;s your battery right now?</h1>
                    <p className="arrival-subcopy">
                      Be honest — one tap and Raquo will line up 3 realistic moves.
                    </p>
                  </>
                ) : (
                  <>
                    <h1 className="arrival-question">Where are you, and what&apos;s with you?</h1>
                    <p className="arrival-subcopy">
                      So we only show moves you can actually start right where you are.
                    </p>
                  </>
                )}
              </div>
            </div>

            {step === 'energy' ? (
              <div className="arrival-choice-stack" role="group" aria-label="Choose your current energy">
                {ENERGY_CHOICES.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`arrival-choice-card tone-${opt.tone}${selectedEnergy === opt.value ? ' preselected' : ''}`}
                    onClick={() => onSelectEnergy(opt.value)}
                  >
                    <span className={`arrival-choice-icon tone-${opt.tone}`}>
                      {opt.icon}
                    </span>
                    <span className="arrival-choice-text">
                      <span className="arrival-choice-title">{opt.title}</span>
                      <span className="arrival-choice-sub">{opt.subtitle}</span>
                    </span>
                    <ArrowRight size={18} className="arrival-choice-arrow" aria-hidden="true" />
                  </button>
                ))}
              </div>
            ) : (
              <>
                <div className="arrival-context-grid" role="group" aria-label="Choose your current location or device">
                  {CONTEXT_CHOICES.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      className={`arrival-context-card${selectedContext === opt.value ? ' preselected' : ''}`}
                      onClick={() => onSelectContext(opt.value)}
                    >
                      <span className="arrival-choice-icon tone-neutral">{opt.icon}</span>
                      <span className="arrival-choice-text">
                        <span className="arrival-choice-title">{opt.title}</span>
                        <span className="arrival-choice-sub">{opt.subtitle}</span>
                      </span>
                    </button>
                  ))}
                </div>

                <div className="arrival-step-footer">
                  <button
                    type="button"
                    className="arrival-back-link"
                    onClick={onBackToEnergy}
                  >
                    <ArrowLeft size={16} aria-hidden="true" />
                    <span>Change energy</span>
                  </button>
                </div>
              </>
            )}
          </div>

          <div className="arrival-escape-row">
            <button
              type="button"
              className="arrival-escape-btn"
              onClick={onSkip}
            >
              Just exploring? Skip straight to Backlog &amp; Schedule
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
