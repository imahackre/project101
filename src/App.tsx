import { useEffect, useMemo, useState } from 'react';
import { CheckInBar } from './components/CheckInBar';
import { QuickCaptureSheet } from './components/QuickCaptureSheet';
import { WeeklySchedule } from './components/WeeklySchedule';
import { createCourse, listCourses, type CourseDraft } from './db/courses';
import { db, ensureUserSettings } from './db/database';
import {
  listFixedBlocks, removeFixedBlock, saveFixedBlock, toggleFixedBlockActive, type FixedBlockDraft,
} from './db/fixedBlocks';
import { openWithMigrationRecovery } from './db/recovery';
import { createQuickTask, listEligibleOpenTasks, type QuickCaptureDraft } from './db/tasks';
import { getLatestTriageSession, recordTriageSession } from './db/triageSessions';
import type {
  BinaryFlag, BlockException, ContextTag, Course, EnergyLevel, FixedBlock, Task, UserSettings,
} from './db/types';
import { computeCurrentGapBadge, filterTasksForCheckIn } from './engine/checkin';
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
  const [courses, setCourses] = useState<Course[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [energy, setEnergy] = useState<EnergyLevel>('medium');
  const [contextTag, setContextTag] = useState<ContextTag>('campus');
  const [manualOverride, setManualOverride] = useState<number | null>(null);
  const [captureOpen, setCaptureOpen] = useState(false);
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
      const [userSettings, savedBlocks, savedExceptions, savedCourses, openTasks, latestSession] = await Promise.all([
        ensureUserSettings(db), listFixedBlocks(db), db.block_exceptions.toArray(),
        listCourses(db), listEligibleOpenTasks(db), getLatestTriageSession(db),
      ]);
      if (cancelled) return;
      setSettings(userSettings);
      setBlocks(savedBlocks);
      setExceptions(savedExceptions);
      setCourses(savedCourses);
      setTasks(openTasks);
      if (latestSession) {
        setEnergy(latestSession.energy_level);
        setContextTag(latestSession.context_tag === 'any' ? 'campus' : latestSession.context_tag);
      }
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

  const gapBadge = useMemo(() => computeCurrentGapBadge({
    nowIso, timeZone, targetBedtime: settings?.target_bedtime ?? '23:30',
    fixedBlocks: blocks, exceptions, manualOverrideMinutes: manualOverride,
  }), [settings, nowIso, timeZone, blocks, exceptions, manualOverride]);

  const filteredTasks = useMemo(
    () => filterTasksForCheckIn(tasks, { contextTag, isUsableGap: gapBadge.isUsable }),
    [tasks, contextTag, gapBadge.isUsable],
  );

  function logCheckIn(nextEnergy: EnergyLevel, nextContext: ContextTag, nextOverride: number | null) {
    const nextMinutes = nextOverride ?? gapBadge.availableMinutes;
    void recordTriageSession(db, { energy_level: nextEnergy, context_tag: nextContext, available_minutes: nextMinutes });
  }

  function handleSelectEnergy(next: EnergyLevel) {
    setEnergy(next);
    logCheckIn(next, contextTag, manualOverride);
  }

  function handleSelectContext(next: ContextTag) {
    setContextTag(next);
    logCheckIn(energy, next, manualOverride);
  }

  function handleSetOverride(next: number | null) {
    setManualOverride(next);
    logCheckIn(energy, contextTag, next);
  }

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

  async function handleCreateTask(draft: QuickCaptureDraft) {
    await createQuickTask(db, draft);
    setTasks(await listEligibleOpenTasks(db));
  }

  async function handleCreateCourse(draft: CourseDraft) {
    const created = await createCourse(db, draft);
    setCourses(await listCourses(db));
    return created;
  }

  const courseById = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses]);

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
      <CheckInBar
        energy={energy} contextTag={contextTag} gapBadge={gapBadge}
        onSelectEnergy={handleSelectEnergy} onSelectContext={handleSelectContext} onSetOverride={handleSetOverride}
      />
      <section className="status-card" aria-label="Today's free gaps">
        <div className="header-row">
          <span className="badge">Raquo &raquo; Offline PWA</span>
          <button className="btn-primary" type="button" aria-label="Open Quick Capture" onClick={() => setCaptureOpen(true)}>
            + Quick Capture
          </button>
        </div>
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
      <section className="status-card" aria-label="Open candidate tasks">
        <h2>Ready for triage ({filteredTasks.length})</h2>
        {!gapBadge.isUsable && <p className="notice">Under 10m available - showing quick &lt;= 10m items only.</p>}
        {filteredTasks.length === 0 ? <p className="empty-note">Nothing fits this check-in right now. Tap + Quick Capture or adjust filters.</p> : (
          <div className="day-group">
            {filteredTasks.map((t) => {
              const course = t.course_id !== null ? courseById.get(t.course_id) : undefined;
              return (
                <div key={t.id} className="block-item">
                  <div>
                    <strong>
                      {course && <span className="course-dot" style={{ backgroundColor: course.color_hex }} />}
                      {course ? `${course.code}: ` : ''}{t.title}
                    </strong>
                    <p className="block-meta">
                      {t.remaining_minutes}m &middot; {t.domain} &middot; {t.energy_level} &middot; {t.context_tag}{t.is_heavy === 1 ? ' \u00b7 heavy' : ''}
                    </p>
                    {t.first_tiny_step && <p className="block-meta">First 2m: {t.first_tiny_step}</p>}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
      <WeeklySchedule blocks={blocks} onSave={handleSave} onToggleActive={handleToggleActive} onDelete={handleDelete} />
      {captureOpen && (
        <QuickCaptureSheet courses={courses} onCreateTask={handleCreateTask} onCreateCourse={handleCreateCourse} onClose={() => setCaptureOpen(false)} />
      )}
    </main>
  );
}
