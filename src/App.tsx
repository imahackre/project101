import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckInBar } from './components/CheckInBar';
import { NowDeck } from './components/NowDeck';
import { QuickCaptureSheet } from './components/QuickCaptureSheet';
import { SnoozedBacklog } from './components/SnoozedBacklog';
import { UndoSnackbar } from './components/UndoSnackbar';
import { WeeklySchedule } from './components/WeeklySchedule';
import { createCourse, listCourses, type CourseDraft } from './db/courses';
import { db, ensureUserSettings } from './db/database';
import {
  listFixedBlocks, removeFixedBlock, saveFixedBlock, toggleFixedBlockActive, type FixedBlockDraft,
} from './db/fixedBlocks';
import { openWithMigrationRecovery } from './db/recovery';
import {
  UNDO_WINDOW_MS, completeTask, listSnoozedOpenTasks, snoozeTask, startTaskAction,
  undoTaskAction, unsnoozeTask, type TaskActionUndoToken,
} from './db/taskActions';
import { createQuickTask, listEligibleOpenTasks, type QuickCaptureDraft } from './db/tasks';
import { getLatestTriageSession, recordTriageSession } from './db/triageSessions';
import type {
  BinaryFlag, BlockException, ContextTag, Course, EnergyLevel, FixedBlock, Task, UserSettings,
} from './db/types';
import { computeCurrentGapBadge } from './engine/checkin';
import { computeTodayFreeGaps } from './engine/gaps';
import { getDeviceTimeZone, nowUtcIso, toLocalParts } from './engine/time';
import { rankNowCards, type NowCard } from './engine/triage';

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
  const [snoozedTasks, setSnoozedTasks] = useState<Task[]>([]);
  const [latestSessionId, setLatestSessionId] = useState<number | null>(null);
  const [busyTaskId, setBusyTaskId] = useState<number | null>(null);
  const [undoBusy, setUndoBusy] = useState(false);
  const [undoBanner, setUndoBanner] = useState<{ message: string; token: TaskActionUndoToken } | null>(null);
  const [startedNotice, setStartedNotice] = useState<string | null>(null);
  const undoTimerRef = useRef<number | null>(null);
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
      const bootNow = nowUtcIso();
      const [userSettings, savedBlocks, savedExceptions, savedCourses, openTasks, savedSnoozed, latestSession] = await Promise.all([
        ensureUserSettings(db), listFixedBlocks(db), db.block_exceptions.toArray(),
        listCourses(db), listEligibleOpenTasks(db, bootNow), listSnoozedOpenTasks(db, bootNow), getLatestTriageSession(db),
      ]);
      if (cancelled) return;
      setSettings(userSettings);
      setBlocks(savedBlocks);
      setExceptions(savedExceptions);
      setCourses(savedCourses);
      setTasks(openTasks);
      setSnoozedTasks(savedSnoozed);
      setNowIso(bootNow);
      if (latestSession) {
        setLatestSessionId(latestSession.id);
        setEnergy(latestSession.energy_level);
        setContextTag(latestSession.context_tag === 'any' ? 'campus' : latestSession.context_tag);
      }
    }
    void boot();
    const timer = window.setInterval(() => {
      const tickNow = nowUtcIso();
      setNowIso(tickNow);
      void Promise.all([listEligibleOpenTasks(db, tickNow), listSnoozedOpenTasks(db, tickNow)]).then(([eligible, snoozed]) => {
        if (cancelled) return;
        setTasks(eligible);
        setSnoozedTasks(snoozed);
      });
    }, 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      if (undoTimerRef.current !== null) window.clearTimeout(undoTimerRef.current);
    };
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

  const nowCards = useMemo(
    () => rankNowCards({
      tasks, courses, nowIso, energy, contextTag,
      availableMinutes: gapBadge.effectiveMinutes, isUsableGap: gapBadge.isUsable,
    }),
    [tasks, courses, nowIso, energy, contextTag, gapBadge.effectiveMinutes, gapBadge.isUsable],
  );

  function logCheckIn(nextEnergy: EnergyLevel, nextContext: ContextTag, nextOverride: number | null) {
    const nextMinutes = nextOverride ?? gapBadge.availableMinutes;
    void recordTriageSession(db, { energy_level: nextEnergy, context_tag: nextContext, available_minutes: nextMinutes })
      .then((session) => setLatestSessionId(session.id));
  }

  async function refreshTaskPools(currentNow = nowUtcIso()) {
    const [eligible, snoozed] = await Promise.all([
      listEligibleOpenTasks(db, currentNow), listSnoozedOpenTasks(db, currentNow),
    ]);
    setTasks(eligible);
    setSnoozedTasks(snoozed);
    setNowIso(currentNow);
  }

  function clearUndoTimer() {
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
  }

  function showUndo(message: string, token: TaskActionUndoToken) {
    clearUndoTimer();
    setUndoBanner({ message, token });
    undoTimerRef.current = window.setTimeout(() => {
      undoTimerRef.current = null;
      setUndoBanner(null);
    }, UNDO_WINDOW_MS);
  }

  function dismissUndo() {
    clearUndoTimer();
    setUndoBanner(null);
  }

  async function handleNotNow(card: NowCard) {
    setBusyTaskId(card.task.id);
    try {
      const actionNow = nowUtcIso();
      const res = await snoozeTask(db, card.task.id, { sessionId: latestSessionId, nowIso: actionNow });
      setStartedNotice(null);
      await refreshTaskPools(actionNow);
      showUndo(`Snoozed "${card.task.title}" for 2h`, res.undo);
    } finally {
      setBusyTaskId(null);
    }
  }

  async function handleDone(card: NowCard) {
    setBusyTaskId(card.task.id);
    try {
      const actionNow = nowUtcIso();
      const res = await completeTask(db, card.task.id, { sessionId: latestSessionId, nowIso: actionNow });
      setStartedNotice(null);
      await refreshTaskPools(actionNow);
      showUndo(`Marked "${card.task.title}" done`, res.undo);
    } finally {
      setBusyTaskId(null);
    }
  }

  async function handleStart(card: NowCard) {
    setBusyTaskId(card.task.id);
    try {
      const actionNow = nowUtcIso();
      await startTaskAction(db, card.task.id, { sessionId: latestSessionId, nowIso: actionNow });
      setStartedNotice(`Started "${card.task.title}" (${card.suggestedMinutes}m). Focus Timer arrives next in US-11.`);
    } finally {
      setBusyTaskId(null);
    }
  }

  async function handleUndo() {
    if (!undoBanner) return;
    clearUndoTimer();
    setUndoBusy(true);
    try {
      await undoTaskAction(db, undoBanner.token);
      setUndoBanner(null);
      await refreshTaskPools();
    } finally {
      setUndoBusy(false);
    }
  }

  async function handleUnsnooze(taskId: number) {
    setBusyTaskId(taskId);
    try {
      await unsnoozeTask(db, taskId);
      await refreshTaskPools();
    } finally {
      setBusyTaskId(null);
    }
  }

  function handleOpenSnoozed() {
    document.getElementById('snoozed-backlog')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
    await refreshTaskPools();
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
      <header className="header-row app-topbar">
        <span className="badge">Raquo &raquo; Offline PWA</span>
        <button className="btn-primary" type="button" aria-label="Open Quick Capture" onClick={() => setCaptureOpen(true)}>
          + Quick Capture
        </button>
      </header>
      <CheckInBar
        energy={energy} contextTag={contextTag} gapBadge={gapBadge}
        onSelectEnergy={handleSelectEnergy} onSelectContext={handleSelectContext} onSetOverride={handleSetOverride}
      />
      {startedNotice && (
        <div className="notice notice-row" role="status" aria-live="polite">
          <span>{startedNotice}</span>
          <button type="button" className="btn-ghost snackbar-close" onClick={() => setStartedNotice(null)}>Close</button>
        </div>
      )}
      <NowDeck
        cards={nowCards} coursesById={courseById} nowIso={nowIso} timeZone={timeZone}
        isUsableGap={gapBadge.isUsable} snoozedCount={snoozedTasks.length} busyTaskId={busyTaskId}
        onOpenCapture={() => setCaptureOpen(true)} onStart={handleStart} onDone={handleDone}
        onNotNow={handleNotNow} onOpenSnoozed={handleOpenSnoozed}
      />
      <SnoozedBacklog
        id="snoozed-backlog" tasks={snoozedTasks} coursesById={courseById} timeZone={timeZone}
        busyTaskId={busyTaskId} onUnsnooze={handleUnsnooze}
      />
      <section className="status-card" aria-label="Today's free gaps">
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
      {captureOpen && (
        <QuickCaptureSheet courses={courses} onCreateTask={handleCreateTask} onCreateCourse={handleCreateCourse} onClose={() => setCaptureOpen(false)} />
      )}
      {undoBanner && (
        <UndoSnackbar message={undoBanner.message} busy={undoBusy} onUndo={handleUndo} onDismiss={dismissUndo} />
      )}
    </main>
  );
}
