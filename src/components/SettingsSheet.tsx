import { useState } from 'react';
import type { ExportBackupResult, RaquoBackupPayload } from '../db/backup';
import {
  advanceEraseStep, cancelEraseStep, ERASE_STEP_1_MESSAGE, ERASE_STEP_2_MESSAGE,
  type EraseConfirmationStep,
} from '../privacy/eraseAllData';
import {
  describeStorageStatus, getAddToHomeScreenSteps, type StoragePersistenceReport,
} from '../privacy/storagePersistence';
import { BackupRestoreSection } from './BackupRestoreSection';

interface SettingsSheetProps {
  onboardingMode?: boolean;
  sleepSummary: string | null;
  storageReport?: StoragePersistenceReport | null;
  onEditSleepAnchors: () => void;
  onExportBackup: () => Promise<ExportBackupResult>;
  onRestoreBackup: (payload: RaquoBackupPayload) => Promise<void>;
  onEraseAllData: () => Promise<void>;
  onClose: () => void;
}

export function SettingsSheet({
  onboardingMode = false, sleepSummary, storageReport = null, onEditSleepAnchors,
  onExportBackup, onRestoreBackup, onEraseAllData, onClose,
}: SettingsSheetProps) {
  const [eraseStep, setEraseStep] = useState<EraseConfirmationStep>('idle');
  const [eraseError, setEraseError] = useState<string | null>(null);
  const [showInstallSteps, setShowInstallSteps] = useState(false);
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

  if (onboardingMode) {
    return (
      <div className="sheet-backdrop" role="dialog" aria-modal="true" aria-label="Restore backup">
        <div className="sheet-panel">
          <div className="header-row">
            <h2>Restore backup</h2>
            <button className="btn-ghost" type="button" onClick={onClose}>Close</button>
          </div>
          <BackupRestoreSection
            disabled={false} hideExport onExportBackup={onExportBackup} onRestoreBackup={onRestoreBackup}
          />
        </div>
      </div>
    );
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

        <BackupRestoreSection disabled={busy} onExportBackup={onExportBackup} onRestoreBackup={onRestoreBackup} />

        <section className="settings-section" aria-label="Local data and privacy">
          <h3>Local data &amp; privacy</h3>
          <p className="block-meta">
            All tasks, schedules, and settings stay local to this browser or device with zero backend sync.
          </p>
          <p className="block-meta">{describeStorageStatus(storageReport)}</p>
          {storageReport && !storageReport.env.isStandalone && !storageReport.env.isCapacitorNative && (
            <div className="row-actions">
              <button type="button" className="btn-ghost" aria-expanded={showInstallSteps} onClick={() => setShowInstallSteps((v) => !v)}>
                {showInstallSteps ? 'Hide Home Screen steps' : 'Add to Home Screen steps'}
              </button>
            </div>
          )}
          {showInstallSteps && storageReport && (
            <ol className="install-steps">{getAddToHomeScreenSteps(storageReport.env).map((step) => <li key={step}>{step}</li>)}</ol>
          )}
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
