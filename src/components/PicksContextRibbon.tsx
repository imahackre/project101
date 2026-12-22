import { useState } from 'react';
import { CalendarClock, Clock, Eye, EyeOff, SlidersHorizontal } from 'lucide-react';
import type { ContextTag, EnergyLevel } from '../db/types';
import { formatContextSummary, formatEnergySummary } from '../engine/appFlow';
import type { ActiveClassPill } from '../engine/blockExceptions';
import type { GapBadgeState } from '../engine/checkin';
import { formatTimeRange12h } from '../engine/time';

const OVERRIDE_PRESETS = [15, 30, 45, 60, 90] as const;

function formatCompactFreeTime(gapBadge: GapBadgeState): string {
  const mins = Math.max(0, Math.round(gapBadge.effectiveMinutes));
  if (mins === 0) return 'No gap';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const dur = h === 0 ? `${m}m` : m === 0 ? `${h}h` : `${h}h ${m}m`;
  return gapBadge.isManualOverride ? `${dur} set` : `${dur} free`;
}

interface PicksContextRibbonProps {
  energy: EnergyLevel;
  contextTag: ContextTag;
  gapBadge: GapBadgeState;
  activeClassPill: ActiveClassPill | null;
  hideTitles: boolean;
  onReopenCheckIn: () => void;
  onSetOverride: (minutes: number | null) => void;
  onOpenClassException: () => void;
  onToggleHideTitles: () => void;
}

export function PicksContextRibbon({
  energy,
  contextTag,
  gapBadge,
  activeClassPill,
  hideTitles,
  onReopenCheckIn,
  onSetOverride,
  onOpenClassException,
  onToggleHideTitles,
}: PicksContextRibbonProps) {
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
    <div className="picks-ribbon-wrap">
      <div className="picks-ribbon" aria-label="Current check-in summary">
        <button
          type="button"
          className="picks-ribbon-link"
          aria-label="Change energy and context check-in"
          onClick={onReopenCheckIn}
        >
          <SlidersHorizontal size={14} aria-hidden="true" className="shrink-0" />
          <span className="truncate">
            {formatEnergySummary(energy)} &middot; {formatContextSummary(contextTag)}
          </span>
        </button>

        <div className="picks-ribbon-right">
          <button
            type="button"
            className={`picks-ribbon-link tabular-nums${overrideOpen ? ' active' : ''}`}
            aria-expanded={overrideOpen}
            aria-label={`Adjust available time (${gapBadge.label})`}
            title={gapBadge.label}
            onClick={() => { setOverrideOpen((prev) => !prev); setOverrideError(null); }}
          >
            <Clock size={14} aria-hidden="true" className="shrink-0" />
            <span>{formatCompactFreeTime(gapBadge)}</span>
          </button>

          <button
            type="button"
            className={`picks-ribbon-icon-btn${hideTitles ? ' active' : ''}`}
            aria-pressed={hideTitles}
            aria-label={hideTitles ? 'Show titles' : 'Hide titles'}
            title={hideTitles ? 'Show titles' : 'Hide titles'}
            onClick={onToggleHideTitles}
          >
            {hideTitles ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
          </button>
        </div>
      </div>

      {overrideOpen && (
        <div className="override-panel picks-override-panel" aria-label="Override available minutes">
          <p className="meta-sub tabular-nums">{gapBadge.label}</p>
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
          {activeClassPill && (
            <button
              type="button"
              className="picks-class-note tabular-nums"
              aria-label={`${activeClassPill.status === 'current' ? 'Current' : 'Upcoming'} block ${activeClassPill.title}, tap to cancel or move`}
              onClick={() => { setOverrideOpen(false); onOpenClassException(); }}
            >
              <CalendarClock size={14} aria-hidden="true" className="shrink-0" />
              <span className="truncate">
                {activeClassPill.status === 'current' ? 'Now' : 'Next'}: {activeClassPill.title} &middot; {formatTimeRange12h(activeClassPill.startTime, activeClassPill.endTime)}
                {activeClassPill.wasRescheduled ? ' (moved)' : ''}
              </span>
              <span className="picks-class-action">Changed?</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
