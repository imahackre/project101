import { useState, type FormEvent } from 'react';
import { ArrowRight, Moon, RotateCcw } from 'lucide-react';
import {
  computeWakeWindowMinutes, evaluateSleepOpportunity, validateSleepAnchors,
  type SleepAnchorDraft,
} from '../engine/sleepAnchors';
import { BottomSheet } from './BottomSheet';
import { RaquoBrandMark, RaquoMascot } from './RaquoMascot';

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
        <div className="progress-header">
          <div className="header-row">
            <div className="brand-lockup" aria-label="Raquo">
              <RaquoBrandMark size={32} />
              <span className="brand-wordmark">Raquo</span>
            </div>
            <span className="deck-counter tabular-nums">Step 1 of 3</span>
          </div>
          <div
            className="progress-track"
            role="progressbar"
            aria-label="Onboarding progress"
            aria-valuenow={33}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="progress-fill" style={{ width: '33%' }} />
          </div>
          <ol className="onboarding-steps-list" aria-label="Setup steps">
            <li className="onboarding-step-item active" aria-current="step">
              <Moon size={15} aria-hidden="true" />
              <span>1. Sleep anchors</span>
            </li>
            <li className="onboarding-step-item">2. First context</li>
            <li className="onboarding-step-item">3. Live Now</li>
          </ol>

          <div className="onboarding-mascot-row">
            <RaquoMascot mood="sleepy" size="md" />
            <div className="companion-speech">
              <h1 style={{ fontSize: '1.35rem', marginBottom: '0.2rem' }}>Set your sleep anchors</h1>
              <p className="companion-body">
                I&apos;m Raquo. We already filled calm defaults below—tweak your bedtime and wake window or keep them as is.
              </p>
            </div>
          </div>
        </div>
      ) : null}

      <form
        id={mode === 'edit' ? 'sleep-anchor-edit-form' : undefined}
        className="form-grid form-grid-datetime"
        noValidate
        onSubmit={(e) => { void handleSubmit(e); }}
      >
        <div className="field">
          <label htmlFor="sa-bedtime">Target bedtime</label>
          <input
            id="sa-bedtime"
            type="time"
            value={targetBedtime}
            aria-invalid={Boolean(errors.target_bedtime)}
            onChange={(e) => { setTargetBedtime(e.target.value); setSubmitError(null); }}
          />
          {errors.target_bedtime && <span className="field-error" role="alert">{errors.target_bedtime}</span>}
        </div>
        <div className="field">
          <label htmlFor="sa-commute">Commute buffer (min)</label>
          <input
            id="sa-commute"
            type="number"
            min={0}
            max={180}
            value={commuteInput}
            aria-invalid={Boolean(errors.default_commute_mins)}
            onChange={(e) => { setCommuteInput(e.target.value); setSubmitError(null); }}
          />
          {errors.default_commute_mins && <span className="field-error" role="alert">{errors.default_commute_mins}</span>}
        </div>
        <div className="field">
          <label htmlFor="sa-wake-earliest">Earliest wake</label>
          <input
            id="sa-wake-earliest"
            type="time"
            value={wakeEarliest}
            aria-invalid={Boolean(errors.anchor_wake_earliest || errors.wake_window)}
            onChange={(e) => { setWakeEarliest(e.target.value); setSubmitError(null); }}
          />
          {errors.anchor_wake_earliest && <span className="field-error" role="alert">{errors.anchor_wake_earliest}</span>}
        </div>
        <div className="field">
          <label htmlFor="sa-wake-latest">Latest wake</label>
          <input
            id="sa-wake-latest"
            type="time"
            value={wakeLatest}
            aria-invalid={Boolean(errors.anchor_wake_latest || errors.wake_window)}
            onChange={(e) => { setWakeLatest(e.target.value); setSubmitError(null); }}
          />
          {errors.anchor_wake_latest && <span className="field-error" role="alert">{errors.anchor_wake_latest}</span>}
        </div>

        {errors.wake_window ? (
          <span className="field-error field-full" role="alert">{errors.wake_window}</span>
        ) : (wakeWidth !== null || opportunity) ? (
          <p className="meta-sub field-full tabular-nums">
            {wakeWidth !== null ? `Wake window: ${wakeWidth}m (15–120m)` : ''}
            {wakeWidth !== null && opportunity ? ' · ' : ''}
            {opportunity ? `Estimated sleep opportunity: ${opportunity.label}` : ''}
          </p>
        ) : null}

        {opportunity?.note && (
          <p className="notice field-full" role="status">{opportunity.note}</p>
        )}
        {submitError && <span className="field-error field-full" role="alert">{submitError}</span>}

        {mode === 'onboarding' && (
          <div className="row-actions field-full" style={{ marginTop: '0.25rem' }}>
            <button className="btn-primary" type="submit" disabled={saving} style={{ flex: 1 }}>
              <span>Continue</span>
              <ArrowRight size={18} aria-hidden="true" />
            </button>
            {onOpenRestore && (
              <button className="btn-ghost" type="button" disabled={saving} onClick={onOpenRestore}>
                <RotateCcw size={16} aria-hidden="true" />
                <span>Restore Backup</span>
              </button>
            )}
          </div>
        )}
      </form>
    </>
  );

  if (mode === 'onboarding') {
    return (
      <main className="onboarding-shell">
        <section className="surface-card flex flex-col gap-5" aria-label="Sleep anchor setup">
          {formContent}
        </section>
      </main>
    );
  }

  return (
    <BottomSheet
      ariaLabel="Edit sleep anchors"
      title="Sleep Anchors"
      dismissible={!saving}
      onClose={onClose}
      confirmAction={{
        formId: 'sleep-anchor-edit-form',
        disabled: saving,
        ariaLabel: 'Save sleep anchors',
      }}
    >
      <div className="flex flex-col gap-4">{formContent}</div>
    </BottomSheet>
  );
}
