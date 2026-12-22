import { useState, type ReactNode } from 'react';
import {
  BatteryLow, Building2, CalendarClock, ChevronDown, ChevronUp, Clock, Eye, EyeOff, Home, Laptop, Smartphone, Sun, Zap,
} from 'lucide-react';
import type { ContextTag, EnergyLevel } from '../db/types';
import type { ActiveClassPill } from '../engine/blockExceptions';
import type { GapBadgeState } from '../engine/checkin';
import { formatTimeRange12h } from '../engine/time';

const ENERGY_OPTIONS: readonly { value: EnergyLevel; label: string; icon: ReactNode }[] = [
  { value: 'low', label: 'Low Battery', icon: <BatteryLow size={17} aria-hidden="true" className="shrink-0" /> },
  { value: 'medium', label: 'Medium', icon: <Sun size={17} aria-hidden="true" className="shrink-0" /> },
  { value: 'high', label: 'High Focus', icon: <Zap size={17} aria-hidden="true" className="shrink-0" /> },
];

const CONTEXT_OPTIONS: readonly { value: ContextTag; label: string; icon: ReactNode }[] = [
  { value: 'campus', label: 'Campus', icon: <Building2 size={16} aria-hidden="true" className="shrink-0" /> },
  { value: 'home', label: 'Home', icon: <Home size={16} aria-hidden="true" className="shrink-0" /> },
  { value: 'phone', label: 'Phone Only', icon: <Smartphone size={16} aria-hidden="true" className="shrink-0" /> },
  { value: 'laptop', label: 'Laptop', icon: <Laptop size={16} aria-hidden="true" className="shrink-0" /> },
];

const OVERRIDE_PRESETS = [15, 30, 45, 60, 90] as const;

interface CheckInBarProps {
  energy: EnergyLevel;
  contextTag: ContextTag;
  gapBadge: GapBadgeState;
  activeClassPill: ActiveClassPill | null;
  hideTitles: boolean;
  onSelectEnergy: (next: EnergyLevel) => void;
  onSelectContext: (next: ContextTag) => void;
  onSetOverride: (minutes: number | null) => void;
  onOpenClassException: () => void;
  onToggleHideTitles: () => void;
}

export function CheckInBar({
  energy, contextTag, gapBadge, activeClassPill, hideTitles,
  onSelectEnergy, onSelectContext, onSetOverride, onOpenClassException, onToggleHideTitles,
}: CheckInBarProps) {
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [customMinutes, setCustomMinutes] = useState('');
  const [overrideError, setOverrideError] = useState<string | null>(null);

  const activeEnergy = ENERGY_OPTIONS.find((opt) => opt.value === energy) ?? ENERGY_OPTIONS[1]!;
  const activeContext = CONTEXT_OPTIONS.find((opt) => opt.value === contextTag) ?? CONTEXT_OPTIONS[0]!;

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

  function energyActiveClass(value: EnergyLevel): string {
    if (energy !== value) return 'choice-btn energy-tile';
    if (value === 'low') return 'choice-btn energy-tile active-energy-low';
    if (value === 'high') return 'choice-btn energy-tile active-energy-high';
    return 'choice-btn energy-tile active';
  }

  return (
    <section className="surface-card checkin-card" aria-label="Energy and context check-in">
      <button
        type="button"
        className={`gap-trigger-btn${gapBadge.isUsable ? '' : ' muted'}`}
        aria-expanded={overrideOpen}
        aria-label="Available free gap"
        onClick={() => { setOverrideOpen(!overrideOpen); setOverrideError(null); }}
      >
        <span className="gap-trigger-main tabular-nums">
          <Clock size={18} aria-hidden="true" className="shrink-0" />
          <span className="truncate">{gapBadge.label}</span>
        </span>
        <span className="gap-hint">{overrideOpen ? 'Close' : 'Adjust'}</span>
      </button>

      {overrideOpen && (
        <div className="override-panel" aria-label="Override available minutes">
          <div className="chip-group">
            {OVERRIDE_PRESETS.map((mins) => (
              <button
                key={mins}
                type="button"
                className="choice-btn"
                onClick={() => { onSetOverride(mins); setOverrideOpen(false); }}
              >
                {mins}m
              </button>
            ))}
            {gapBadge.isManualOverride && (
              <button
                type="button"
                className="choice-btn active"
                onClick={() => { onSetOverride(null); setOverrideOpen(false); }}
              >
                Use auto
              </button>
            )}
          </div>
          <div className="override-custom">
            <input
              type="number"
              min={1}
              max={600}
              placeholder="Custom min"
              aria-label="Custom available minutes"
              value={customMinutes}
              onChange={(e) => { setCustomMinutes(e.target.value); setOverrideError(null); }}
            />
            <button className="btn-ghost btn-compact" type="button" onClick={applyCustom}>Apply</button>
          </div>
          {overrideError && <span className="field-error" role="alert">{overrideError}</span>}
        </div>
      )}

      {activeClassPill && (
        <button
          type="button"
          className="class-trigger-btn"
          aria-label={`${activeClassPill.status === 'current' ? 'Current' : 'Upcoming'} block ${activeClassPill.title}, tap to cancel or move`}
          onClick={onOpenClassException}
        >
          <span className="gap-trigger-main tabular-nums">
            <CalendarClock size={17} aria-hidden="true" className="shrink-0" />
            <span className="truncate">
              {activeClassPill.status === 'current' ? 'Now' : 'Next'}: {activeClassPill.title} &middot; {formatTimeRange12h(activeClassPill.startTime, activeClassPill.endTime)}
              {activeClassPill.wasRescheduled ? ' (moved)' : ''}
            </span>
          </span>
          <span className="gap-hint">Changed?</span>
        </button>
      )}

      {/* Mobile-first spacious 1-row check-in summary bar (expands roomy 2x2 / 3-col controls on tap) */}
      <div className="mobile-checkin-summary">
        <button
          type="button"
          className={`mobile-checkin-trigger${mobileFiltersOpen ? ' open' : ''}`}
          aria-expanded={mobileFiltersOpen}
          aria-label="Change energy and device check-in"
          onClick={() => setMobileFiltersOpen((prev) => !prev)}
        >
          <span className="mobile-checkin-values">
            <span className="mobile-checkin-item">
              {activeEnergy.icon}
              <span>{activeEnergy.label}</span>
            </span>
            <span className="mobile-checkin-sep" aria-hidden="true">&middot;</span>
            <span className="mobile-checkin-item">
              {activeContext.icon}
              <span>{activeContext.label}</span>
            </span>
          </span>
          <span className="mobile-checkin-chevron" aria-hidden="true">
            {mobileFiltersOpen ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
          </span>
        </button>
        <button
          type="button"
          className={`btn-ghost btn-icon${hideTitles ? ' active' : ''}`}
          aria-pressed={hideTitles}
          aria-label={hideTitles ? 'Show titles' : 'Hide titles'}
          title={hideTitles ? 'Show titles' : 'Hide titles'}
          onClick={onToggleHideTitles}
        >
          {hideTitles ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
        </button>
      </div>

      {/* Spacious Energy + Context controls (always open on desktop, expands smoothly on mobile) */}
      <div className={`checkin-controls-body${mobileFiltersOpen ? ' open' : ''}`}>
        <div className="checkin-group">
          <span className="section-label">Energy right now</span>
          <div className="tactile-choice-grid" role="group" aria-label="Current energy">
            {ENERGY_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={energyActiveClass(opt.value)}
                aria-pressed={energy === opt.value}
                onClick={() => onSelectEnergy(opt.value)}
              >
                {opt.icon}
                <span>{opt.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="checkin-group">
          <span className="section-label">Where &amp; device</span>
          <div className="tactile-choice-grid cols-2" role="group" aria-label="Current context">
            {CONTEXT_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`choice-btn context-tile${contextTag === opt.value ? ' active' : ''}`}
                aria-pressed={contextTag === opt.value}
                onClick={() => onSelectContext(opt.value)}
              >
                {opt.icon}
                <span>{opt.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="privacy-toggle-row desktop-privacy-row">
          <span className="section-label">Classroom privacy</span>
          <button
            type="button"
            className={`btn-ghost btn-compact${hideTitles ? ' active' : ''}`}
            aria-pressed={hideTitles}
            onClick={onToggleHideTitles}
          >
            {hideTitles ? <EyeOff size={15} aria-hidden="true" className="shrink-0" /> : <Eye size={15} aria-hidden="true" className="shrink-0" />}
            <span>{hideTitles ? 'Show titles' : 'Hide titles'}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
