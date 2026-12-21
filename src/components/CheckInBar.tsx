import { useState } from 'react';
import type { ContextTag, EnergyLevel } from '../db/types';
import type { ActiveClassPill } from '../engine/blockExceptions';
import type { GapBadgeState } from '../engine/checkin';

const ENERGY_OPTIONS: readonly { value: EnergyLevel; label: string }[] = [
  { value: 'low', label: 'Low Battery' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High Focus' },
];

const CONTEXT_OPTIONS: readonly { value: ContextTag; label: string }[] = [
  { value: 'campus', label: 'Campus' },
  { value: 'home', label: 'Home' },
  { value: 'phone', label: 'Phone Only' },
  { value: 'laptop', label: 'Laptop' },
];

const OVERRIDE_PRESETS = [15, 30, 45, 60, 90] as const;

interface CheckInBarProps {
  energy: EnergyLevel;
  contextTag: ContextTag;
  gapBadge: GapBadgeState;
  activeClassPill: ActiveClassPill | null;
  onSelectEnergy: (next: EnergyLevel) => void;
  onSelectContext: (next: ContextTag) => void;
  onSetOverride: (minutes: number | null) => void;
  onOpenClassException: () => void;
}

export function CheckInBar({
  energy, contextTag, gapBadge, activeClassPill,
  onSelectEnergy, onSelectContext, onSetOverride, onOpenClassException,
}: CheckInBarProps) {
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [customMinutes, setCustomMinutes] = useState('');
  const [overrideError, setOverrideError] = useState<string | null>(null);

  function applyCustom() {
    const parsed = Number(customMinutes);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 600) {
      setOverrideError('Enter 1 to 600 minutes');
      return;
    }
    onSetOverride(parsed);
    setCustomMinutes('');
    setOverrideError(null);
    setOverrideOpen(false);
  }

  return (
    <section className="status-card checkin-card" aria-label="Energy and context check-in">
      <div className="header-row">
        <button
          type="button"
          className={`gap-badge-btn${gapBadge.isUsable ? '' : ' muted'}`}
          aria-expanded={overrideOpen}
          aria-label="Available free gap"
          onClick={() => { setOverrideOpen(!overrideOpen); setOverrideError(null); }}
        >
          <span>{gapBadge.label}</span>
          <span className="gap-hint">{overrideOpen ? 'close' : 'adjust'}</span>
        </button>
      </div>
      {overrideOpen && (
        <div className="override-panel" aria-label="Override available minutes">
          <div className="chip-group">
            {OVERRIDE_PRESETS.map((mins) => (
              <button key={mins} type="button" className="chip" onClick={() => { onSetOverride(mins); setOverrideOpen(false); }}>
                {mins}m
              </button>
            ))}
            {gapBadge.isManualOverride && (
              <button type="button" className="chip active" onClick={() => { onSetOverride(null); setOverrideOpen(false); }}>
                Use auto
              </button>
            )}
          </div>
          <div className="override-custom">
            <input
              type="number" min={1} max={600} placeholder="Custom min" aria-label="Custom available minutes"
              value={customMinutes} onChange={(e) => { setCustomMinutes(e.target.value); setOverrideError(null); }}
            />
            <button className="btn-ghost" type="button" onClick={applyCustom}>Apply</button>
          </div>
          {overrideError && <span className="field-error" role="alert">{overrideError}</span>}
        </div>
      )}
      {activeClassPill && (
        <button
          type="button"
          className="class-pill-btn"
          aria-label={`${activeClassPill.status === 'current' ? 'Current' : 'Upcoming'} block ${activeClassPill.title}, tap to cancel or move`}
          onClick={onOpenClassException}
        >
          <span>
            {activeClassPill.status === 'current' ? 'Now' : 'Next'}: {activeClassPill.title} &middot; {activeClassPill.startTime}-{activeClassPill.endTime}
            {activeClassPill.wasRescheduled ? ' (moved)' : ''}
          </span>
          <span className="gap-hint">canceled / moved?</span>
        </button>
      )}
      <div className="checkin-row">
        <span className="checkin-label">Energy</span>
        <div className="chip-group" role="group" aria-label="Current energy">
          {ENERGY_OPTIONS.map((opt) => (
            <button key={opt.value} type="button" className={`chip${energy === opt.value ? ' active' : ''}`}
              aria-pressed={energy === opt.value} onClick={() => onSelectEnergy(opt.value)}>
              {opt.label}
            </button>
          ))}
        </div>
      </div>
      <div className="checkin-row">
        <span className="checkin-label">Context</span>
        <div className="chip-group" role="group" aria-label="Current context">
          {CONTEXT_OPTIONS.map((opt) => (
            <button key={opt.value} type="button" className={`chip${contextTag === opt.value ? ' active' : ''}`}
              aria-pressed={contextTag === opt.value} onClick={() => onSelectContext(opt.value)}>
              {opt.label}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
