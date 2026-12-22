import { useState, type FormEvent } from 'react';
import {
  getDefaultPushedDeadline, shiftDeadlineDraftDays, validatePushedDeadline,
  type DeadlineDraft,
} from '../db/deadlines';
import type { Task } from '../db/types';
import { formatTime12h, nowUtcIso, toLocalParts, type UtcIso } from '../engine/time';
import { BottomSheet } from './BottomSheet';

const PUSH_PRESETS = [
  { label: '+1 day', days: 1 },
  { label: '+3 days', days: 3 },
  { label: '+1 week', days: 7 },
] as const;

interface DeadlinePushedSheetProps {
  task: Task;
  nowIso: UtcIso;
  timeZone: string;
  busy: boolean;
  onSave: (draft: DeadlineDraft) => Promise<void>;
  onClose: () => void;
}

export function DeadlinePushedSheet({
  task, nowIso, timeZone, busy, onSave, onClose,
}: DeadlinePushedSheetProps) {
  const [draft, setDraft] = useState<DeadlineDraft>(() => getDefaultPushedDeadline(task, nowIso, timeZone));
  const [formError, setFormError] = useState<string | null>(null);
  const fallbackDate = toLocalParts(nowIso, timeZone).date;
  const currentDue = task.due_at ? toLocalParts(task.due_at, timeZone) : null;
  const liveValidation = validatePushedDeadline(draft, { timeZone, nowIso });
  const visibleError = formError ?? (liveValidation.ok ? null : liveValidation.error);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const freshCheck = validatePushedDeadline(draft, { timeZone, nowIso: nowUtcIso() });
    if (!freshCheck.ok) {
      setFormError(freshCheck.error);
      return;
    }
    setFormError(null);
    await onSave(draft);
  }

  return (
    <BottomSheet
      ariaLabel={`Push deadline for ${task.title}`}
      title="Deadline Pushed"
      dismissible={!busy}
      onClose={onClose}
      confirmAction={{
        formId: 'deadline-pushed-form',
        disabled: busy || !liveValidation.ok,
        ariaLabel: 'Save new deadline',
      }}
    >
      <p className="now-card-meta">{task.title}</p>
      <p className="meta-sub tabular-nums" style={{ marginBottom: '0.85rem' }}>
        {currentDue ? `Current deadline: ${currentDue.date} ${formatTime12h(currentDue.time)}` : 'No deadline set yet.'}
      </p>
      <div className="tactile-choice-grid" role="group" aria-label="Quick deadline shifts" style={{ marginBottom: '0.9rem' }}>
        {PUSH_PRESETS.map((preset) => (
          <button
            key={preset.days}
            type="button"
            className="choice-btn"
            disabled={busy}
            onClick={() => {
              setDraft((prev) => shiftDeadlineDraftDays(prev, preset.days, fallbackDate));
              setFormError(null);
            }}
          >
            {preset.label}
          </button>
        ))}
      </div>
      <form id="deadline-pushed-form" className="form-grid form-grid-datetime" noValidate onSubmit={(e) => { void handleSubmit(e); }}>
          <div className="field">
            <label htmlFor="dp-date">New date</label>
            <input
              id="dp-date"
              type="date"
              value={draft.date}
              disabled={busy}
              onChange={(e) => { setDraft({ ...draft, date: e.target.value }); setFormError(null); }}
            />
          </div>
          <div className="field">
            <label htmlFor="dp-time">New time</label>
            <input
              id="dp-time"
              type="time"
              value={draft.time}
              disabled={busy}
              onChange={(e) => { setDraft({ ...draft, time: e.target.value }); setFormError(null); }}
            />
          </div>
          {visibleError && <span className="field-error field-full" role="alert">{visibleError}</span>}
      </form>
    </BottomSheet>
  );
}
