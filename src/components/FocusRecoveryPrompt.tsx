import { Check, X } from 'lucide-react';
import type { InterruptedFocusPrompt } from '../db/focusSessions';
import { BottomSheet } from './BottomSheet';
import { RaquoMascot } from './RaquoMascot';

interface FocusRecoveryPromptProps {
  prompt: InterruptedFocusPrompt;
  busy: boolean;
  onLog: () => void;
  onDiscard: () => void;
}

export function FocusRecoveryPrompt({ prompt, busy, onLog, onDiscard }: FocusRecoveryPromptProps) {
  return (
    <BottomSheet ariaLabelledBy="focus-recovery-title" dismissible={false}>
        <div className="flex items-center gap-4 mb-3">
          <RaquoMascot mood="resting" size="sm" />
          <div>
            <p className="card-kicker" style={{ marginBottom: '0.2rem' }}>Focus Session Recovery</p>
            <h2 id="focus-recovery-title" style={{ marginBottom: 0 }}>Unfinished focus session</h2>
          </div>
        </div>
        <p>You focused on <strong>{prompt.task.title}</strong> for {prompt.elapsedMinutes}m. Log it?</p>
        <div className="row-actions">
          <button type="button" className="btn-primary" disabled={busy} onClick={onLog} style={{ flex: 1 }}>
            <Check size={17} aria-hidden="true" />
            <span>Log</span>
          </button>
          <button type="button" className="btn-ghost" disabled={busy} onClick={onDiscard}>
            <X size={16} aria-hidden="true" />
            <span>Discard</span>
          </button>
        </div>
    </BottomSheet>
  );
}
