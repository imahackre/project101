import { useState } from 'react';
import { Download, HardDrive, X } from 'lucide-react';
import { getAddToHomeScreenSteps, type StoragePersistenceReport } from '../privacy/storagePersistence';

interface StoragePersistenceBannerProps {
  report: StoragePersistenceReport;
  onOpenBackup: () => void;
  onDismiss: () => void;
}

export function StoragePersistenceBanner({ report, onOpenBackup, onDismiss }: StoragePersistenceBannerProps) {
  const [showSteps, setShowSteps] = useState(false);
  return (
    <section className="surface-card-soft" aria-label="Local storage durability reminder">
      <div className="header-row">
        <div className="card-kicker" style={{ marginBottom: 0 }}>
          <HardDrive size={15} aria-hidden="true" />
          <span className="kicker-accent-indigo">Local storage tip</span>
        </div>
        <button type="button" className="btn-ghost btn-compact" onClick={onDismiss}>
          <X size={14} aria-hidden="true" />
          <span>Dismiss</span>
        </button>
      </div>
      <p>
        {report.env.isNonStandaloneSafari
          ? 'Regular Safari tabs can clear browser storage after 7 inactive days. Add Raquo to your Home Screen or export a JSON backup anytime.'
          : 'This browser keeps local storage on a best-effort basis. Add Raquo to your Home Screen or export a JSON backup anytime.'}
      </p>
      <div className="row-actions">
        <button
          type="button"
          className="btn-ghost btn-compact"
          aria-expanded={showSteps}
          onClick={() => setShowSteps((v) => !v)}
        >
          {showSteps ? 'Hide Home Screen steps' : 'Add to Home Screen steps'}
        </button>
        <button type="button" className="btn-primary btn-compact" onClick={onOpenBackup}>
          <Download size={15} aria-hidden="true" />
          <span>Export JSON backup</span>
        </button>
      </div>
      {showSteps && (
        <ol className="install-steps">{getAddToHomeScreenSteps(report.env).map((step) => <li key={step}>{step}</li>)}</ol>
      )}
    </section>
  );
}
