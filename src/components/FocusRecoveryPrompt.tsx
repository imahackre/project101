import type { InterruptedFocusPrompt } from '../db/focusSessions';

interface FocusRecoveryPromptProps {
  prompt: InterruptedFocusPrompt;
  busy: boolean;
  onLog: () => void;
  onDiscard: () => void;
}

export function FocusRecoveryPrompt({ prompt, busy, onLog, onDiscard }: FocusRecoveryPromptProps) {
  return (
    <div className="sheet-backdrop" role="dialog" aria-modal="true" aria-labelledby="focus-recovery-title">
      <div className="sheet-panel">
        <span className="badge">Focus Session Recovery</span>
        <h2 id="focus-recovery-title">Unfinished focus session</h2>
        <p>You focused on {prompt.task.title} for {prompt.elapsedMinutes}m. Log it?</p>
        <div className="row-actions">
          <button type="button" className="btn-primary" disabled={busy} onClick={onLog}>
            Log
          </button>
          <button type="button" className="btn-ghost" disabled={busy} onClick={onDiscard}>
            Discard
          </button>
        </div>
      </div>
    </div>
  );
}
