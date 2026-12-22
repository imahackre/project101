import { useRef, useState, type ChangeEvent } from 'react';
import { Download, Upload } from 'lucide-react';
import {
  MAX_BACKUP_BYTES, OVERSIZED_BACKUP_ERROR, parseAndValidateBackupJson,
  type BackupPreview, type ExportBackupResult, type RaquoBackupPayload,
} from '../db/backup';

interface BackupRestoreSectionProps {
  disabled: boolean;
  hideExport?: boolean;
  onExportBackup: () => Promise<ExportBackupResult>;
  onRestoreBackup: (payload: RaquoBackupPayload) => Promise<void>;
}

async function deliverBackupFile(json: string, filename: string): Promise<'shared' | 'downloaded' | 'canceled'> {
  const blob = new Blob([json], { type: 'application/json' });
  if (typeof File === 'function' && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    const file = new File([blob], filename, { type: 'application/json' });
    if (typeof navigator.canShare !== 'function' || navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'Raquo Backup' });
        return 'shared';
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') return 'canceled';
      }
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
  return 'downloaded';
}

export function BackupRestoreSection({
  disabled, hideExport = false, onExportBackup, onRestoreBackup,
}: BackupRestoreSectionProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState<'export' | 'restore' | null>(null);
  const [preview, setPreview] = useState<BackupPreview | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const locked = disabled || busy !== null;

  async function handleExport() {
    setBusy('export'); setError(null); setStatusNote(null);
    try {
      const exported = await onExportBackup();
      const method = await deliverBackupFile(exported.json, exported.filename);
      if (method !== 'canceled') {
        setStatusNote(`${method === 'shared' ? 'Shared' : 'Saved'} ${exported.filename} (${exported.totalRecords} records).`);
      }
    } catch {
      setError('Unable to export backup. Please retry.');
    } finally { setBusy(null); }
  }

  async function handleFileSelect(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError(null); setStatusNote(null); setPreview(null);
    if (file.size > MAX_BACKUP_BYTES) { setError(OVERSIZED_BACKUP_ERROR); return; }
    let raw: string;
    try { raw = await file.text(); } catch {
      setError('Unable to read the selected file; no data was changed');
      return;
    }
    const parsed = parseAndValidateBackupJson(raw, file.size);
    if (!parsed.ok) { setError(parsed.error); return; }
    setPreview(parsed.preview);
  }

  async function handleConfirmRestore() {
    if (!preview) return;
    setBusy('restore'); setError(null); setStatusNote(null);
    try {
      await onRestoreBackup(preview.payload);
      setPreview(null);
    } catch {
      setError('Unable to restore backup; existing data was left unchanged.');
    } finally { setBusy(null); }
  }

  return (
    <section className="settings-group" aria-label="Backup and restore">
      <h3>Backup &amp; restore</h3>
      <p className="meta-sub">
        {hideExport
          ? 'Have an earlier Raquo backup? Select your JSON file to restore tasks, schedule blocks, and settings.'
          : 'Export a schema-versioned JSON copy of all 9 local tables, or restore from a saved backup file.'}
      </p>
      <input
        ref={fileInputRef}
        className="sr-only"
        type="file"
        accept="application/json,.json"
        aria-label="Select Raquo JSON backup file"
        onChange={(e) => { void handleFileSelect(e); }}
      />
      {!preview && (
        <div className="row-actions">
          {!hideExport && (
            <button type="button" className="btn-primary btn-compact" disabled={locked} onClick={() => { void handleExport(); }}>
              <Download size={15} aria-hidden="true" />
              <span>{busy === 'export' ? 'Exporting...' : 'Export Backup (JSON)'}</span>
            </button>
          )}
          <button
            type="button"
            className={hideExport ? 'btn-primary btn-compact' : 'btn-ghost btn-compact'}
            disabled={locked}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={15} aria-hidden="true" />
            <span>Restore Backup (JSON)</span>
          </button>
        </div>
      )}
      {preview && (
        <div className="settings-confirm" role="region" aria-label="Backup restore preview">
          <span className="section-label">Backup preview &middot; Schema v{preview.payload.schemaVersion}</span>
          <div className="backup-summary-line tabular-nums">
            <span>Tasks: {preview.counts.tasks}</span>
            <span>Fixed blocks: {preview.counts.fixed_blocks}</span>
            <span>Courses: {preview.counts.courses}</span>
            <span>Goals: {preview.counts.goals}</span>
            <span>Reflections: {preview.counts.nightly_reflections}</span>
            <span>Total: {preview.totalRecords}</span>
          </div>
          {preview.strippedFieldCount > 0 && (
            <p className="meta-sub">
              {preview.strippedFieldCount} unexpected field{preview.strippedFieldCount === 1 ? '' : 's'} will be stripped before import.
            </p>
          )}
          <p className="meta-sub">Confirming replaces all 9 local tables on this device in one atomic transaction.</p>
          <div className="row-actions">
            <button type="button" className="btn-ghost btn-compact" disabled={locked} onClick={() => setPreview(null)}>Cancel</button>
            <button type="button" className="btn-primary btn-compact" disabled={locked} onClick={() => { void handleConfirmRestore(); }}>
              {busy === 'restore' ? 'Restoring...' : 'Confirm Restore'}
            </button>
          </div>
        </div>
      )}
      {statusNote && <p className="notice" role="status">{statusNote}</p>}
      {error && <span className="field-error" role="alert">{error}</span>}
    </section>
  );
}
