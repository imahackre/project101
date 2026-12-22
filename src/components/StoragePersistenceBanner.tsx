import { useState } from 'react';
import { getAddToHomeScreenSteps, type StoragePersistenceReport } from '../privacy/storagePersistence';

interface StoragePersistenceBannerProps {
  report: StoragePersistenceReport;
  onOpenBackup: () => void;
  onDismiss: () => void;
}

export function StoragePersistenceBanner({ report, onOpenBackup, onDismiss }: StoragePersistenceBannerProps) {
  const [showSteps, setShowSteps] = useState(false);
  return (
    <section className="status-card" aria-label="Local storage durability reminder">
      <div className="header-row">
        <span className="badge">Local Storage</span>
        <button type="button" className="btn-ghost" onClick={onDismiss}>Dismiss</button>
      </div>
      <p>
        {report.env.isNonStandaloneSafari
          ? 'Regular Safari tabs can clear browser storage after 7 inactive days. Add Raquo to your Home Screen or export a JSON backup anytime.'
          : 'This browser keeps local storage on a best-effort basis. Add Raquo to your Home Screen or export a JSON backup anytime.'}
      </p>
      <div className="row-actions">
        <button type="button" className="btn-ghost" aria-expanded={showSteps} onClick={() => setShowSteps((v) => !v)}>
          {showSteps ? 'Hide Home Screen steps' : 'Add to Home Screen steps'}
        </button>
        <button type="button" className="btn-primary" onClick={onOpenBackup}>Export JSON backup</button>
      </div>
      {showSteps && (
        <ol className="install-steps">{getAddToHomeScreenSteps(report.env).map((step) => <li key={step}>{step}</li>)}</ol>
      )}
    </section>
  );
}
