import { computeUsableGapMinutes } from './engine/gapSmoke';

export function App() {
  const sampleGap = computeUsableGapMinutes(555, 600);

  return (
    <main className="app-shell">
      <section className="status-card" aria-label="PulsePlan offline status">
        <span className="badge">Milestone R1 - Offline PWA Ready</span>
        <h1>PulsePlan</h1>
        <p>
          Calm, offline-first study and life triage for college students. All scheduling runs
          locally in your browser with zero account wall.
        </p>
        <p className="metric">
          Engine check: {sampleGap}m free window computed locally on device.
        </p>
      </section>
    </main>
  );
}
