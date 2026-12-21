import { useEffect, useMemo, useState } from 'react';
import { WeeklySchedule } from './components/WeeklySchedule';
import { db, ensureUserSettings } from './db/database';
import {
  listFixedBlocks, removeFixedBlock, saveFixedBlock, toggleFixedBlockActive, type FixedBlockDraft,
} from './db/fixedBlocks';
import { openWithMigrationRecovery } from './db/recovery';
import type { BinaryFlag, BlockException, FixedBlock, UserSettings } from './db/types';
import { computeTodayFreeGaps } from './engine/gaps';
import { getDeviceTimeZone, nowUtcIso, toLocalParts } from './engine/time';

interface RecoveryState { errorName: string; recoveryJson: string | null; suggestedFilename: string | null }

function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h === 0 ? `${m}m` : m === 0 ? `${h}h` : `${h}h ${m}m`;
}

function downloadRecovery(json: string, filename: string) {
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function App() {
  const timeZone = useMemo(() => getDeviceTimeZone(), []);
  const [recovery, setRecovery] = useState<RecoveryState | null>(null);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [blocks, setBlocks] = useState<FixedBlock[]>([]);
  const [exceptions, setExceptions] = useState<BlockException[]>([]);
  const [nowIso, setNowIso] = useState<string>(() => nowUtcIso());

  useEffect(() => {
    let cancelled = false;
    async function boot() {
      const opened = await openWithMigrationRecovery(db);
      if (cancelled) return;
      if (!opened.ok) {
        setRecovery({ errorName: opened.errorName, recoveryJson: opened.recoveryJson, suggestedFilename: opened.suggestedFilename });
        return;
      }
      const [userSettings, savedBlocks, savedExceptions] = await Promise.all([
        ensureUserSettings(db), listFixedBlocks(db), db.block_exceptions.toArray(),
      ]);
      if (cancelled) return;
      setSettings(userSettings);
      setBlocks(savedBlocks);
      setExceptions(savedExceptions);
    }
    void boot();
    const timer = window.setInterval(() => setNowIso(nowUtcIso()), 60_000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, []);

  const today = useMemo(() => (
    settings ? computeTodayFreeGaps({
      nowIso, timeZone, targetBedtime: settings.target_bedtime, fixedBlocks: blocks, exceptions,
    }) : null
  ), [settings, nowIso, timeZone, blocks, exceptions]);

  async function handleSave(draft: FixedBlockDraft, editingId?: number) {
    const res = await saveFixedBlock(db, draft, editingId);
    setBlocks(await listFixedBlocks(db));
    return res;
  }

  async function handleToggleActive(id: number, isActive: BinaryFlag) {
    await toggleFixedBlockActive(db, id, isActive);
    setBlocks(await listFixedBlocks(db));
  }

  async function handleDelete(id: number) {
    await removeFixedBlock(db, id);
    setBlocks(await listFixedBlocks(db));
  }

  if (recovery) {
    return (
      <main className="app-shell">
        <section className="status-card" aria-label="Database recovery">
          <span className="badge">Local Data Protection</span>
          <h1>Storage upgrade paused</h1>
          <p>Raquo preserved your existing offline data after a local storage upgrade error ({recovery.errorName}).</p>
          {recovery.recoveryJson && (
            <button className="btn-primary" type="button" onClick={() => downloadRecovery(recovery.recoveryJson!, recovery.suggestedFilename ?? 'raquo-recovery.json')}>
              Download JSON Backup
            </button>
          )}
        </section>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <section className="status-card" aria-label="Today's free gaps">
        <span className="badge">Raquo &raquo; Offline PWA</span>
        <h1>Today&apos;s free windows</h1>
        {today && settings ? (
          <>
            <p aria-live="polite">
              {today.totalFreeMinutes > 0
                ? `${formatMinutes(today.totalFreeMinutes)} free before ${settings.target_bedtime} (${timeZone}).`
                : `Past ${settings.target_bedtime} bedtime cutoff. Good time to wind down.`}
            </p>
            {today.gaps.length > 0 && (
              <div className="gap-list">
                {today.gaps.map((gap) => (
                  <span key={gap.startMinute} className="gap-pill">
                    {toLocalParts(gap.startIso, timeZone).time}-{toLocalParts(gap.endIso, timeZone).time} ({formatMinutes(gap.durationMinutes)})
                  </span>
                ))}
              </div>
            )}
          </>
        ) : <p>Loading local schedule...</p>}
      </section>
      <WeeklySchedule blocks={blocks} onSave={handleSave} onToggleActive={handleToggleActive} onDelete={handleDelete} />
    </main>
  );
}
