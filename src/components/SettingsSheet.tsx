import { useState } from 'react';
import { Moon, ShieldCheck, Sun, Trash2 } from 'lucide-react';
import type { ExportBackupResult, RaquoBackupPayload } from '../db/backup';
import type { RaquoTheme } from '../engine/theme';
import {
  advanceEraseStep, cancelEraseStep, ERASE_STEP_1_MESSAGE, ERASE_STEP_2_MESSAGE,
  type EraseConfirmationStep,
} from '../privacy/eraseAllData';
import {
  describeStorageStatus, getAddToHomeScreenSteps, type StoragePersistenceReport,
} from '../privacy/storagePersistence';
import { BackupRestoreSection } from './BackupRestoreSection';
import { BottomSheet } from './BottomSheet';

interface SettingsSheetProps {
  onboardingMode?: boolean;
  theme: RaquoTheme;
  onChangeTheme: (theme: RaquoTheme) => void;
  sleepSummary: string | null;
  storageReport?: StoragePersistenceReport | null;
  onEditSleepAnchors: () => void;
  onExportBackup: () => Promise<ExportBackupResult>;
  onRestoreBackup: (payload: RaquoBackupPayload) => Promise<void>;
  onEraseAllData: () => Promise<void>;
  onClose: () => void;
}

export function SettingsSheet({
  onboardingMode = false, theme, onChangeTheme, sleepSummary, storageReport = null, onEditSleepAnchors,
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
      <BottomSheet ariaLabel="Restore backup" title="Restore backup" onClose={onClose}>
        <BackupRestoreSection
          disabled={false} hideExport onExportBackup={onExportBackup} onRestoreBackup={onRestoreBackup}
        />
      </BottomSheet>
    );
  }

  return (
    <BottomSheet ariaLabel="Settings" title="Settings" dismissible={!busy} onClose={onClose}>

        <section className="settings-group" aria-label="Appearance settings">
          <h3>Appearance</h3>
          <p className="meta-sub">Switch between crisp Daylight Paper and cozy Midnight Den.</p>
          <div className="segmented" role="group" aria-label="Color theme">
            <button
              type="button"
              className={`seg-btn${theme === 'light' ? ' active' : ''}`}
              aria-pressed={theme === 'light'}
              onClick={() => onChangeTheme('light')}
            >
              <span className="inline-flex items-center gap-1.5">
                <Sun size={15} aria-hidden="true" />
                <span>Daylight Paper</span>
              </span>
            </button>
            <button
              type="button"
              className={`seg-btn${theme === 'dark' ? ' active' : ''}`}
              aria-pressed={theme === 'dark'}
              onClick={() => onChangeTheme('dark')}
            >
              <span className="inline-flex items-center gap-1.5">
                <Moon size={15} aria-hidden="true" />
                <span>Midnight Den</span>
              </span>
            </button>
          </div>
        </section>

        <section className="settings-group" aria-label="Sleep anchors settings">
          <h3>Sleep anchors</h3>
          {sleepSummary && <p className="meta-sub tabular-nums">{sleepSummary}</p>}
          <div className="row-actions">
            <button
              className="btn-ghost btn-compact"
              type="button"
              disabled={busy}
              onClick={() => { onClose(); onEditSleepAnchors(); }}
            >
              Edit sleep anchors
            </button>
          </div>
        </section>

        <BackupRestoreSection disabled={busy} onExportBackup={onExportBackup} onRestoreBackup={onRestoreBackup} />

        <section className="settings-group" aria-label="Local data and privacy">
          <h3 className="inline-flex items-center gap-1.5">
            <ShieldCheck size={16} aria-hidden="true" />
            <span>Local data &amp; privacy</span>
          </h3>
          <p className="meta-sub">
            All tasks, schedules, and settings stay local to this browser or device with zero backend sync.
          </p>
          <p className="meta-sub">{describeStorageStatus(storageReport)}</p>
          {storageReport && !storageReport.env.isStandalone && !storageReport.env.isCapacitorNative && (
            <div className="row-actions">
              <button
                type="button"
                className="btn-ghost btn-compact"
                aria-expanded={showInstallSteps}
                onClick={() => setShowInstallSteps((v) => !v)}
              >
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
                className="btn-ghost btn-compact"
                onClick={() => { setEraseError(null); setEraseStep(advanceEraseStep('idle')); }}
              >
                <Trash2 size={15} aria-hidden="true" />
                <span>Erase All Data</span>
              </button>
            </div>
          )}
          {eraseStep === 'step1' && (
            <div className="settings-confirm" role="alertdialog" aria-label="Erase all data step 1 of 2">
              <span className="section-label">Step 1 of 2</span>
              <p>{ERASE_STEP_1_MESSAGE}</p>
              <div className="row-actions">
                <button type="button" className="btn-ghost btn-compact" onClick={() => setEraseStep(cancelEraseStep())}>
                  Cancel
                </button>
                <button type="button" className="btn-caution btn-compact" onClick={() => setEraseStep(advanceEraseStep('step1'))}>
                  Continue
                </button>
              </div>
            </div>
          )}
          {(eraseStep === 'step2' || eraseStep === 'erasing') && (
            <div className="settings-confirm" role="alertdialog" aria-label="Erase all data step 2 of 2">
              <span className="section-label">Step 2 of 2</span>
              <p>{ERASE_STEP_2_MESSAGE}</p>
              <div className="row-actions">
                <button type="button" className="btn-ghost btn-compact" disabled={busy} onClick={() => setEraseStep(cancelEraseStep())}>
                  Cancel
                </button>
                <button type="button" className="btn-caution btn-compact" disabled={busy} onClick={() => { void confirmFinalErase(); }}>
                  {busy ? 'Erasing...' : 'Erase Everything'}
                </button>
              </div>
            </div>
          )}
          {eraseError && <span className="field-error" role="alert">{eraseError}</span>}
        </section>
    </BottomSheet>
  );
}
