import { RotateCcw, X } from 'lucide-react';

interface UndoSnackbarProps {
  message: string;
  busy?: boolean;
  onUndo: () => void;
  onDismiss: () => void;
}

export function UndoSnackbar({ message, busy = false, onUndo, onDismiss }: UndoSnackbarProps) {
  return (
    <aside className="undo-snackbar" role="status" aria-live="polite">
      <p className="snackbar-msg">{message}</p>
      <div className="snackbar-actions">
        <button type="button" className="btn-primary btn-compact" disabled={busy} onClick={onUndo}>
          <RotateCcw size={15} aria-hidden="true" />
          <span>Undo</span>
        </button>
        <button type="button" className="btn-ghost btn-icon" aria-label="Dismiss undo" onClick={onDismiss}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
