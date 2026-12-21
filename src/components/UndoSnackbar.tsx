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
        <button type="button" className="btn-primary" disabled={busy} onClick={onUndo}>
          Undo
        </button>
        <button type="button" className="btn-ghost snackbar-close" aria-label="Dismiss undo" onClick={onDismiss}>
          Close
        </button>
      </div>
    </aside>
  );
}
