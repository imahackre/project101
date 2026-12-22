import { CalendarX2, Clock3 } from 'lucide-react';
import {
  canShiftBlockTime, DELAY_PRESET_MINUTES, shiftBlockTimes, type ActiveClassPill,
} from '../engine/blockExceptions';
import { formatTimeRange12h } from '../engine/time';
import { BottomSheet } from './BottomSheet';

interface ClassExceptionSheetProps {
  pill: ActiveClassPill;
  busy: boolean;
  onCancelClass: () => void;
  onDelayClass: (delayMinutes: number) => void;
  onClose: () => void;
}

export function ClassExceptionSheet({
  pill, busy, onCancelClass, onDelayClass, onClose,
}: ClassExceptionSheetProps) {
  const anyBlocked = DELAY_PRESET_MINUTES.some((mins) => !canShiftBlockTime(pill.startTime, mins));

  return (
    <BottomSheet
      ariaLabel={`Schedule exception for ${pill.title}`}
      title={pill.title}
      dismissible={!busy}
      onClose={onClose}
    >
        <p className="now-card-meta tabular-nums">
          {pill.status === 'current' ? 'In progress' : 'Upcoming today'} &middot; {formatTimeRange12h(pill.startTime, pill.endTime)}
          {pill.wasRescheduled ? ' (moved)' : ''}
        </p>
        <p className="meta-sub">
          Applies to today ({pill.exceptionDate}) only and refreshes your free gap immediately.
        </p>
        <div className="exception-actions" role="group" aria-label="Schedule exception actions">
          <button
            type="button"
            className="btn-primary action-start"
            disabled={busy}
            onClick={onCancelClass}
          >
            <CalendarX2 size={18} aria-hidden="true" />
            <span>Class Canceled</span>
          </button>
          {DELAY_PRESET_MINUTES.map((mins) => {
            const allowed = canShiftBlockTime(pill.startTime, mins);
            const preview = allowed ? shiftBlockTimes(pill.startTime, pill.endTime, mins) : null;
            const deltaLabel = mins === 60 ? '+1h' : `+${mins}m`;
            return (
              <button
                key={mins}
                type="button"
                className="btn-ghost"
                disabled={busy || !allowed}
                onClick={() => onDelayClass(mins)}
              >
                <Clock3 size={16} aria-hidden="true" />
                <span>Moved / Delayed {deltaLabel}{preview ? ` (${formatTimeRange12h(preview.startTime, preview.endTime)})` : ''}</span>
              </button>
            );
          })}
        </div>
        {anyBlocked && (
          <p className="meta-sub" style={{ marginTop: '0.65rem' }}>
            Start time cannot shift past midnight for today.
          </p>
        )}
    </BottomSheet>
  );
}
