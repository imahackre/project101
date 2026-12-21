import { useState } from 'react';
import {
  advanceEraseStep, cancelEraseStep, ERASE_STEP_1_MESSAGE, ERASE_STEP_2_MESSAGE,
  type EraseConfirmationStep,
} from '../privacy/eraseAllData';

interface SettingsSheetProps {
  sleepSummary: string | null;
  onEditSleepAnchors: () => void;
  onEraseAllData: () => Promise<void>;
  onClose: () => void;
}

export function SettingsSheet({
  sleepSummary, onEditSleepAnchors, onEraseAllData, onClose,
}: SettingsSheetProps) {
  const [eraseStep, setEraseStep] = useState<EraseConfirmationStep>('idle');
  const [eraseError, setEraseError] = useState<string | null>(null);
  const busy = eraseStep === 'erasing';

  async function confirmFinalErase() {
    setEraseStep(advanceEraseStep('step2'));
    setEraseError(null);
    try {
      await onEraseAllData();
    } catch {
      setEraseError('Unable to erase local data. Please retry.');
      setEraseStep(cancelEraseStep());
    }
  }

  return (
    <div className="sheet-backdrop" role="dialog" aria-modal="true" aria-label="Settings">
      <div className="sheet-panel">
        <div className="header-row">
          <h2>Settings</h2>
          <button className="btn-ghost" type="button" disabled={busy} onClick={onClose}>Close</button>
        </div>

        <section className="settings-section" aria-label="Sleep anchors settings">
          <h3>Sleep anchors</h3>
          {sleepSummary && <p className="block-meta">{sleepSummary}</p>}
          <div className="row-actions">
            <button
              className="btn-ghost"
              type="button"
              disabled={busy}
              onClick={() => { onClose(); onEditSleepAnchors(); }}
            >
              Edit sleep anchors
            </button>
          </div>
        </section>

        <section className="settings-section" aria-label="Local data and privacy">
          <h3>Local data &amp; privacy</h3>
          <p className="block-meta">
            All tasks, schedules, and settings stay local to this browser or device with zero backend sync.
          </p>
          {eraseStep === 'idle' && (
            <div className="row-actions">
              <button
                type="button"
                className="btn-ghost"
                onClick={() => { setEraseError(null); setEraseStep(advanceEraseStep('idle')); }}
              >
                Erase All Data
              </button>
            </div>
          )}
          {eraseStep === 'step1' && (
            <div className="settings-confirm" role="alertdialog" aria-label="Erase all data step 1 of 2">
              <span className="checkin-label">Step 1 of 2</span>
              <p>{ERASE_STEP_1_MESSAGE}</p>
              <div className="row-actions">
                <button type="button" className="btn-ghost" onClick={() => setEraseStep(cancelEraseStep())}>
                  Cancel
                </button>
                <button type="button" className="btn-caution" onClick={() => setEraseStep(advanceEraseStep('step1'))}>
                  Continue
                </button>
              </div>
            </div>
          )}
          {(eraseStep === 'step2' || eraseStep === 'erasing') && (
            <div className="settings-confirm" role="alertdialog" aria-label="Erase all data step 2 of 2">
              <span className="checkin-label">Step 2 of 2</span>
              <p>{ERASE_STEP_2_MESSAGE}</p>
              <div className="row-actions">
                <button type="button" className="btn-ghost" disabled={busy} onClick={() => setEraseStep(cancelEraseStep())}>
                  Cancel
                </button>
                <button type="button" className="btn-caution" disabled={busy} onClick={() => { void confirmFinalErase(); }}>
                  {busy ? 'Erasing...' : 'Erase Everything'}
                </button>
              </div>
            </div>
          )}
          {eraseError && <span className="field-error" role="alert">{eraseError}</span>}
        </section>
      </div>
    </div>
  );
}
