import {
  canShiftBlockTime, DELAY_PRESET_MINUTES, shiftBlockTimes, type ActiveClassPill,
} from '../engine/blockExceptions';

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
    <div className="sheet-backdrop" role="dialog" aria-modal="true" aria-label={`Schedule exception for ${pill.title}`}>
      <div className="sheet-panel">
        <div className="header-row">
          <h2>{pill.title}</h2>
          <button className="btn-ghost" type="button" disabled={busy} onClick={onClose}>Close</button>
        </div>
        <p className="now-card-meta">
          {pill.status === 'current' ? 'In progress' : 'Upcoming today'} &middot; {pill.startTime}-{pill.endTime}
          {pill.wasRescheduled ? ' (moved)' : ''}
        </p>
        <p className="block-meta">
          Applies to today ({pill.exceptionDate}) only and refreshes your free gap immediately.
        </p>
        <div className="exception-actions" role="group" aria-label="Schedule exception actions">
          <button
            type="button"
            className="btn-primary action-start"
            disabled={busy}
            onClick={onCancelClass}
          >
            Class Canceled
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
                Moved / Delayed {deltaLabel}{preview ? ` (${preview.startTime}-${preview.endTime})` : ''}
              </button>
            );
          })}
        </div>
        {anyBlocked && (
          <p className="block-meta" style={{ marginTop: '0.6rem' }}>
            Start time cannot shift past midnight for today.
          </p>
        )}
      </div>
    </div>
  );
}
