import { useState, type FormEvent } from 'react';
import {
  computeWakeWindowMinutes, evaluateSleepOpportunity, validateSleepAnchors,
  type SleepAnchorDraft,
} from '../engine/sleepAnchors';

interface SleepAnchorSetupProps {
  mode: 'onboarding' | 'edit';
  initial: SleepAnchorDraft;
  onSave: (draft: SleepAnchorDraft) => Promise<void>;
  onOpenRestore?: () => void;
  onClose?: () => void;
}

export function SleepAnchorSetup({ mode, initial, onSave, onOpenRestore, onClose }: SleepAnchorSetupProps) {
  const [targetBedtime, setTargetBedtime] = useState(initial.target_bedtime);
  const [wakeEarliest, setWakeEarliest] = useState(initial.anchor_wake_earliest);
  const [wakeLatest, setWakeLatest] = useState(initial.anchor_wake_latest);
  const [commuteInput, setCommuteInput] = useState(String(initial.default_commute_mins));
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const parsedCommute = commuteInput.trim() === '' ? Number.NaN : Number(commuteInput);
  const draft: SleepAnchorDraft = {
    target_bedtime: targetBedtime,
    anchor_wake_earliest: wakeEarliest,
    anchor_wake_latest: wakeLatest,
    default_commute_mins: parsedCommute,
  };
  const errors = validateSleepAnchors(draft);
  const hasErrors = Object.keys(errors).length > 0;
  const wakeWidth = !errors.anchor_wake_earliest && !errors.anchor_wake_latest && !errors.wake_window
    ? computeWakeWindowMinutes(draft.anchor_wake_earliest, draft.anchor_wake_latest)
    : null;
  const opportunity = !errors.target_bedtime && !errors.anchor_wake_earliest
    ? evaluateSleepOpportunity(draft.target_bedtime, draft.anchor_wake_earliest)
    : null;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (hasErrors) return;
    setSaving(true);
    setSubmitError(null);
    try {
      await onSave(draft);
    } catch (err: unknown) {
      setSubmitError(err instanceof RangeError ? err.message : 'Unable to save sleep anchors');
    } finally {
      setSaving(false);
    }
  }

  const formContent = (
    <>
      {mode === 'onboarding' ? (
        <div>
          <span className="badge">Step 1 of 3 &middot; Sleep anchors</span>
          <h1>Set your sleep anchors</h1>
          <p>Start from these defaults or adjust your bedtime, wake window, and commute buffer. You can change them anytime.</p>
        </div>
      ) : (
        <div className="header-row">
          <h2>Sleep anchors</h2>
          <button className="btn-ghost" type="button" onClick={onClose}>Close</button>
        </div>
      )}
      <form className="form-grid" noValidate onSubmit={(e) => { void handleSubmit(e); }}>
        <div className="field">
          <label htmlFor="sa-bedtime">Target bedtime</label>
          <input
            id="sa-bedtime" type="time" value={targetBedtime} aria-invalid={Boolean(errors.target_bedtime)}
            onChange={(e) => { setTargetBedtime(e.target.value); setSubmitError(null); }}
          />
          {errors.target_bedtime && <span className="field-error" role="alert">{errors.target_bedtime}</span>}
        </div>
        <div className="field">
          <label htmlFor="sa-commute">Commute buffer (min)</label>
          <input
            id="sa-commute" type="number" min={0} max={180} value={commuteInput}
            aria-invalid={Boolean(errors.default_commute_mins)}
            onChange={(e) => { setCommuteInput(e.target.value); setSubmitError(null); }}
          />
          {errors.default_commute_mins && <span className="field-error" role="alert">{errors.default_commute_mins}</span>}
        </div>
        <div className="field">
          <label htmlFor="sa-wake-earliest">Earliest wake</label>
          <input
            id="sa-wake-earliest" type="time" value={wakeEarliest}
            aria-invalid={Boolean(errors.anchor_wake_earliest || errors.wake_window)}
            onChange={(e) => { setWakeEarliest(e.target.value); setSubmitError(null); }}
          />
          {errors.anchor_wake_earliest && <span className="field-error" role="alert">{errors.anchor_wake_earliest}</span>}
        </div>
        <div className="field">
          <label htmlFor="sa-wake-latest">Latest wake</label>
          <input
            id="sa-wake-latest" type="time" value={wakeLatest}
            aria-invalid={Boolean(errors.anchor_wake_latest || errors.wake_window)}
            onChange={(e) => { setWakeLatest(e.target.value); setSubmitError(null); }}
          />
          {errors.anchor_wake_latest && <span className="field-error" role="alert">{errors.anchor_wake_latest}</span>}
        </div>
        {errors.wake_window ? (
          <span className="field-error field-full" role="alert">{errors.wake_window}</span>
        ) : wakeWidth !== null ? (
          <span className="sleep-meta field-full">Wake window: {wakeWidth}m (15-120m)</span>
        ) : null}
        {opportunity && (
          <span className="sleep-meta field-full">Estimated sleep opportunity: {opportunity.label}</span>
        )}
        {opportunity?.note && (
          <p className="notice field-full" role="status">{opportunity.note}</p>
        )}
        {submitError && <span className="field-error field-full" role="alert">{submitError}</span>}
        <div className="row-actions field-full">
          <button className="btn-primary" type="submit" disabled={saving}>
            {mode === 'onboarding' ? 'Continue' : 'Save anchors'}
          </button>
          {mode === 'onboarding' && onOpenRestore && (
            <button className="btn-ghost" type="button" disabled={saving} onClick={onOpenRestore}>
              Restore Backup (JSON)
            </button>
          )}
          {mode === 'edit' && (
            <button className="btn-ghost" type="button" onClick={onClose}>Cancel</button>
          )}
        </div>
      </form>
    </>
  );

  if (mode === 'onboarding') {
    return (
      <main className="app-shell">
        <section className="status-card sleep-setup-card" aria-label="Sleep anchor setup">
          {formContent}
        </section>
      </main>
    );
  }

  return (
    <div className="sheet-backdrop" role="dialog" aria-modal="true" aria-label="Edit sleep anchors">
      <div className="sheet-panel">{formContent}</div>
    </div>
  );
}
