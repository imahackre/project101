import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BacklogView } from './components/BacklogView';
import { CheckInBar } from './components/CheckInBar';
import { ClassExceptionSheet } from './components/ClassExceptionSheet';
import { DeadlinePushedSheet } from './components/DeadlinePushedSheet';
import { FocusRecoveryPrompt } from './components/FocusRecoveryPrompt';
import { FocusTimer } from './components/FocusTimer';
import { NowDeck } from './components/NowDeck';
import { OnboardingContextStep } from './components/OnboardingContextStep';
import { QuickCaptureSheet } from './components/QuickCaptureSheet';
import { SettingsSheet } from './components/SettingsSheet';
import { SleepAnchorSetup } from './components/SleepAnchorSetup';
import { StoragePersistenceBanner } from './components/StoragePersistenceBanner';
import { UndoSnackbar } from './components/UndoSnackbar';
import { WeeklySchedule } from './components/WeeklySchedule';
import { exportBackupJson, restoreBackupAtomically, type RaquoBackupPayload } from './db/backup';
import {
  cancelBlockForDate, listBlockExceptions, rescheduleBlockForDate,
  undoBlockException, type BlockExceptionUndoToken,
} from './db/blockExceptions';
import { createCourse, listCourses, type CourseDraft } from './db/courses';
import { db, ensureUserSettings } from './db/database';
import {
  pushTaskDeadline, undoDeadlinePush, type DeadlineDraft, type DeadlinePushUndoToken,
} from './db/deadlines';
import {
  listFixedBlocks, removeFixedBlock, saveFixedBlock, toggleFixedBlockActive, type FixedBlockDraft,
} from './db/fixedBlocks';
import {
  completeFocusSession, detectInterruptedFocusSession, logPartialFocusProgress, type InterruptedFocusPrompt,
} from './db/focusSessions';
import { createSpacedGoal, listGoals } from './db/goals';
import { listTodayTaskEvents, logRecoveryBreak, startTaskWithOverride } from './db/guardrails';
import {
  completeMovementReset, dismissMovementResetForToday, undoMovementEvent, type MovementUndoToken,
} from './db/movement';
import {
  completeOnboardingContext, hasCompletedFirstFocusBlock, type OnboardingContextInput,
} from './db/onboarding';
import { openWithMigrationRecovery } from './db/recovery';
import {
  UNDO_WINDOW_MS, completeTask, listSnoozedOpenTasks, snoozeTask, startTaskAction,
  undoTaskAction, unsnoozeTask, type TaskActionUndoToken,
} from './db/taskActions';
import { createQuickTask, listEligibleOpenTasks, type QuickCaptureDraft } from './db/tasks';
import { getLatestTriageSession, recordTriageSession } from './db/triageSessions';
import type {
  BinaryFlag, BlockException, ContextTag, Course, EnergyLevel, FixedBlock, Goal, Task, TaskEvent, TriageSession, UserSettings,
} from './db/types';
import { getUserSettings, saveSleepAnchors } from './db/userSettings';
import { selectCurrentOrUpcomingBlock } from './engine/blockExceptions';
import { computeCurrentGapBadge } from './engine/checkin';
import {
  clearActiveFocusSession, computeElapsedFocusMinutes, createActiveFocusSession, pauseFocusSession,
  resumeFocusSession, saveActiveFocusSession, type ActiveFocusSession,
} from './engine/focusTimer';
import { computeTodayFreeGaps } from './engine/gaps';
import type { GoalDraft } from './engine/goalChunker';
import { buildGuardedNowDeck } from './engine/guardrails';
import type { MovementCard } from './engine/movement';
import type { SleepAnchorDraft } from './engine/sleepAnchors';
import { getDeviceTimeZone, localDateOf, nowUtcIso, toLocalParts, type UtcIso } from './engine/time';
import type { NowCard } from './engine/triage';
import { partitionBacklogTasks, type AppTab, type BacklogFilter } from './engine/views';
import { eraseAllLocalData } from './privacy/eraseAllData';
import { logSafeError } from './privacy/safeLogger';
import {
  dismissStorageReminder, isStorageReminderDismissed, requestPersistentStorage,
  shouldShowStorageReminder, type StoragePersistenceReport,
} from './privacy/storagePersistence';

interface RecoveryState { errorName: string; recoveryJson: string | null; suggestedFilename: string | null }
type UndoToken = TaskActionUndoToken | BlockExceptionUndoToken | DeadlinePushUndoToken | MovementUndoToken;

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

interface WorkspaceSnapshot {
  settings: UserSettings; blocks: FixedBlock[]; exceptions: BlockException[]; courses: Course[];
  goals: Goal[]; tasks: Task[]; allTasks: Task[]; snoozedTasks: Task[]; todayEvents: TaskEvent[];
  latestSession: TriageSession | null; interrupted: InterruptedFocusPrompt | null; firstFocusDone: boolean; loadedAt: UtcIso;
}

async function loadWorkspaceSnapshot(currentNow: UtcIso, timeZone: string): Promise<WorkspaceSnapshot> {
  const [
    settings, blocks, exceptions, courses, goals, tasks,
    snoozedTasks, allTasks, todayEvents, latestSession, interrupted, firstFocusDone,
  ] = await Promise.all([
    getUserSettings(db), listFixedBlocks(db), listBlockExceptions(db),
    listCourses(db), listGoals(db), listEligibleOpenTasks(db, currentNow), listSnoozedOpenTasks(db, currentNow),
    db.tasks.toArray(), listTodayTaskEvents(db, currentNow, timeZone),
    getLatestTriageSession(db), detectInterruptedFocusSession(db, { nowIso: currentNow }), hasCompletedFirstFocusBlock(db),
  ]);
  return {
    settings, blocks, exceptions, courses, goals, tasks,
    allTasks, snoozedTasks, todayEvents, latestSession, interrupted, firstFocusDone, loadedAt: currentNow,
  };
}

export function App() {
  const timeZone = useMemo(() => getDeviceTimeZone(), []);
  const [recovery, setRecovery] = useState<RecoveryState | null>(null);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [blocks, setBlocks] = useState<FixedBlock[]>([]);
  const [exceptions, setExceptions] = useState<BlockException[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [allTasks, setAllTasks] = useState<Task[]>([]);
  const [snoozedTasks, setSnoozedTasks] = useState<Task[]>([]);
  const [todayEvents, setTodayEvents] = useState<TaskEvent[]>([]);
  const [latestSessionId, setLatestSessionId] = useState<number | null>(null);
  const [busyTaskId, setBusyTaskId] = useState<number | null>(null);
  const [guardrailBusy, setGuardrailBusy] = useState(false);
  const [movementBusy, setMovementBusy] = useState(false);
  const [activeTab, setActiveTab] = useState<AppTab>('now');
  const [backlogFilter, setBacklogFilter] = useState<BacklogFilter>('open');
  const [undoBusy, setUndoBusy] = useState(false);
  const [undoBanner, setUndoBanner] = useState<{ message: string; token: UndoToken } | null>(null);
  const [exceptionSheetOpen, setExceptionSheetOpen] = useState(false);
  const [exceptionBusy, setExceptionBusy] = useState(false);
  const [deadlineTask, setDeadlineTask] = useState<Task | null>(null);
  const [deadlineBusy, setDeadlineBusy] = useState(false);
  const [startedNotice, setStartedNotice] = useState<string | null>(null);
  const [activeFocus, setActiveFocus] = useState<{ session: ActiveFocusSession; task: Task } | null>(null);
  const [interruptedFocus, setInterruptedFocus] = useState<InterruptedFocusPrompt | null>(null);
  const [focusBusy, setFocusBusy] = useState(false);
  const undoTimerRef = useRef<number | null>(null);
  const [energy, setEnergy] = useState<EnergyLevel>('medium');
  const [contextTag, setContextTag] = useState<ContextTag>('campus');
  const [manualOverride, setManualOverride] = useState<number | null>(null);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sleepSetupDone, setSleepSetupDone] = useState(false);
  const [sleepEditorOpen, setSleepEditorOpen] = useState(false);
  const [firstFocusDone, setFirstFocusDone] = useState(false);
  const [storageReport, setStorageReport] = useState<StoragePersistenceReport | null>(null);
  const [storageReminderDismissed, setStorageReminderDismissed] = useState<boolean>(() => isStorageReminderDismissed());
  const [nowIso, setNowIso] = useState<string>(() => nowUtcIso());

  const applyWorkspaceSnapshot = useCallback((snap: WorkspaceSnapshot) => {
    setSettings(snap.settings);
    setBlocks(snap.blocks);
    setExceptions(snap.exceptions);
    setCourses(snap.courses);
    setGoals(snap.goals);
    setTasks(snap.tasks);
    setAllTasks(snap.allTasks);
    setSnoozedTasks(snap.snoozedTasks);
    setTodayEvents(snap.todayEvents);
    setNowIso(snap.loadedAt);
    setFirstFocusDone(snap.firstFocusDone);
    setInterruptedFocus(snap.interrupted);
    setLatestSessionId(snap.latestSession?.id ?? null);
    setEnergy(snap.latestSession?.energy_level ?? 'medium');
    setContextTag(!snap.latestSession || snap.latestSession.context_tag === 'any' ? 'campus' : snap.latestSession.context_tag);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function boot() {
      const opened = await openWithMigrationRecovery(db);
      if (cancelled) return;
      if (!opened.ok) {
        setRecovery({ errorName: opened.errorName, recoveryJson: opened.recoveryJson, suggestedFilename: opened.suggestedFilename });
        return;
      }
      const snap = await loadWorkspaceSnapshot(nowUtcIso(), timeZone);
      if (cancelled) return;
      applyWorkspaceSnapshot(snap);
    }
    void boot();
    const timer = window.setInterval(() => {
      if (!db.isOpen()) return;
      const tickNow = nowUtcIso();
      setNowIso(tickNow);
      void Promise.all([
        listEligibleOpenTasks(db, tickNow), listSnoozedOpenTasks(db, tickNow),
        db.tasks.toArray(), listTodayTaskEvents(db, tickNow, timeZone),
      ]).then(([eligible, snoozed, everyTask, events]) => {
        if (cancelled) return;
        setTasks(eligible);
        setSnoozedTasks(snoozed);
        setAllTasks(everyTask);
        setTodayEvents(events);
      });
    }, 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      if (undoTimerRef.current !== null) window.clearTimeout(undoTimerRef.current);
    };
  }, [applyWorkspaceSnapshot, timeZone]);

  useEffect(() => {
    if (settings?.onboarding_completed !== 1) return;
    let cancelled = false;
    void requestPersistentStorage().then((report) => { if (!cancelled) setStorageReport(report); });
    return () => { cancelled = true; };
  }, [settings?.onboarding_completed]);

  const today = useMemo(() => (
    settings ? computeTodayFreeGaps({
      nowIso, timeZone, targetBedtime: settings.target_bedtime, fixedBlocks: blocks, exceptions,
    }) : null
  ), [settings, nowIso, timeZone, blocks, exceptions]);

  const gapBadge = useMemo(() => computeCurrentGapBadge({
    nowIso, timeZone, targetBedtime: settings?.target_bedtime ?? '23:30',
    fixedBlocks: blocks, exceptions, manualOverrideMinutes: manualOverride,
  }), [settings, nowIso, timeZone, blocks, exceptions, manualOverride]);

  const activeClassPill = useMemo(
    () => selectCurrentOrUpcomingBlock({ nowIso, timeZone, fixedBlocks: blocks, exceptions }),
    [nowIso, timeZone, blocks, exceptions],
  );

  const guardedDeck = useMemo(
    () => buildGuardedNowDeck({
      tasks, allTasks, events: todayEvents, courses, nowIso, timeZone,
      targetBedtime: settings?.target_bedtime ?? '23:30',
      energy, contextTag, availableMinutes: gapBadge.effectiveMinutes, isUsableGap: gapBadge.isUsable,
    }),
    [tasks, allTasks, todayEvents, courses, nowIso, timeZone, settings?.target_bedtime, energy, contextTag, gapBadge.effectiveMinutes, gapBadge.isUsable],
  );

  function logCheckIn(nextEnergy: EnergyLevel, nextContext: ContextTag, nextOverride: number | null) {
    const nextMinutes = nextOverride ?? gapBadge.availableMinutes;
    void recordTriageSession(db, { energy_level: nextEnergy, context_tag: nextContext, available_minutes: nextMinutes })
      .then((session) => setLatestSessionId(session.id));
  }

  async function refreshTaskPools(currentNow = nowUtcIso()) {
    const [eligible, snoozed, everyTask, events] = await Promise.all([
      listEligibleOpenTasks(db, currentNow), listSnoozedOpenTasks(db, currentNow),
      db.tasks.toArray(), listTodayTaskEvents(db, currentNow, timeZone),
    ]);
    setTasks(eligible);
    setSnoozedTasks(snoozed);
    setAllTasks(everyTask);
    setTodayEvents(events);
    setNowIso(currentNow);
  }

  function clearUndoTimer() {
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
  }

  function showUndo(message: string, token: UndoToken) {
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

  async function handleCompleteTask(task: Task) {
    setBusyTaskId(task.id);
    try {
      const actionNow = nowUtcIso();
      const res = await completeTask(db, task.id, { sessionId: latestSessionId, nowIso: actionNow });
      setStartedNotice(null);
      await refreshTaskPools(actionNow);
      showUndo(`Marked "${task.title}" done`, res.undo);
    } finally {
      setBusyTaskId(null);
    }
  }

  function handleDone(card: NowCard) {
    return handleCompleteTask(card.task);
  }

  function launchFocusTimer(task: Task, plannedMinutes: number, startedAt: UtcIso) {
    const session = createActiveFocusSession({
      taskId: task.id, sessionId: latestSessionId, plannedMinutes, startedAt,
    });
    saveActiveFocusSession(session);
    dismissUndo();
    setStartedNotice(null);
    setInterruptedFocus(null);
    setActiveFocus({ session, task });
  }

  async function handleStart(card: NowCard) {
    setBusyTaskId(card.task.id);
    try {
      const actionNow = nowUtcIso();
      const ev = await startTaskAction(db, card.task.id, { sessionId: latestSessionId, nowIso: actionNow });
      setTodayEvents((prev) => [...prev, ev]);
      launchFocusTimer(card.task, Math.max(1, Math.min(600, Math.round(card.suggestedMinutes))), actionNow);
    } finally {
      setBusyTaskId(null);
    }
  }

  async function handleStartBacklogTask(task: Task) {
    setBusyTaskId(task.id);
    try {
      const actionNow = nowUtcIso();
      const res = await startTaskWithOverride(db, task.id, {
        sessionId: latestSessionId, nowIso: actionNow, guardrailActive: guardedDeck.state.suppressHighEnergyStudy,
      });
      setTodayEvents((prev) => [...prev, ...(res.overrideEvent ? [res.overrideEvent] : []), res.startedEvent]);
      const course = task.course_id !== null ? courseById.get(task.course_id) : undefined;
      const mult = course && Number.isFinite(course.ema_time_multiplier) && course.ema_time_multiplier > 0
        ? course.ema_time_multiplier : 1;
      launchFocusTimer(task, Math.max(1, Math.min(600, Math.round(task.remaining_minutes * mult))), actionNow);
    } finally {
      setBusyTaskId(null);
    }
  }

  async function handleLogRecoveryBreak(minutes: number) {
    setGuardrailBusy(true);
    try {
      const actionNow = nowUtcIso();
      await logRecoveryBreak(db, { minutes, sessionId: latestSessionId, nowIso: actionNow });
      await refreshTaskPools(actionNow);
      setStartedNotice(`Logged ${minutes}m recovery break. Ready when you are.`);
    } finally {
      setGuardrailBusy(false);
    }
  }

  function handleWindDown() {
    setStartedNotice(`Wind-down started ahead of your ${settings?.target_bedtime ?? '23:30'} bedtime. Tomorrow's tasks can wait.`);
  }

  async function handleCompleteMovement(card: MovementCard) {
    setMovementBusy(true);
    try {
      const actionNow = nowUtcIso();
      const res = await completeMovementReset(db, {
        minutes: card.suggestedMinutes, sessionId: latestSessionId, nowIso: actionNow,
      });
      setStartedNotice(null);
      await refreshTaskPools(actionNow);
      showUndo(`Completed ${card.title} (${card.suggestedMinutes}m)`, res.undo);
    } finally {
      setMovementBusy(false);
    }
  }

  async function handleDismissMovement(card: MovementCard) {
    setMovementBusy(true);
    try {
      const actionNow = nowUtcIso();
      const res = await dismissMovementResetForToday(db, { sessionId: latestSessionId, nowIso: actionNow });
      setStartedNotice(null);
      await refreshTaskPools(actionNow);
      showUndo(`Hid ${card.title} for today`, res.undo);
    } finally {
      setMovementBusy(false);
    }
  }

  function handleToggleFocusPause(actionNow: UtcIso) {
    if (!activeFocus) return;
    const next = activeFocus.session.pausedAt
      ? resumeFocusSession(activeFocus.session, actionNow)
      : pauseFocusSession(activeFocus.session, actionNow);
    saveActiveFocusSession(next);
    setActiveFocus({ ...activeFocus, session: next });
  }

  async function handleFocusDone() {
    if (!activeFocus) return;
    setFocusBusy(true);
    try {
      const actionNow = nowUtcIso();
      const elapsedMinutes = computeElapsedFocusMinutes(activeFocus.session, actionNow);
      const res = await completeFocusSession(db, {
        taskId: activeFocus.task.id, elapsedMinutes, sessionId: activeFocus.session.sessionId, nowIso: actionNow,
      });
      clearActiveFocusSession();
      setActiveFocus(null);
      setFirstFocusDone(true);
      setCourses(await listCourses(db));
      await refreshTaskPools(actionNow);
      setStartedNotice(`Marked "${res.task.title}" done (${elapsedMinutes}m focused).`);
    } finally { setFocusBusy(false); }
  }

  async function handleFocusPartial() {
    if (!activeFocus) return;
    setFocusBusy(true);
    try {
      const actionNow = nowUtcIso();
      const elapsedMinutes = computeElapsedFocusMinutes(activeFocus.session, actionNow);
      const res = await logPartialFocusProgress(db, {
        taskId: activeFocus.task.id, elapsedMinutes, sessionId: activeFocus.session.sessionId, nowIso: actionNow,
      });
      clearActiveFocusSession();
      setActiveFocus(null);
      setFirstFocusDone(true);
      await refreshTaskPools(actionNow);
      setStartedNotice(`Logged ${elapsedMinutes}m on "${res.task.title}" (${res.task.remaining_minutes}m remaining).`);
    } finally { setFocusBusy(false); }
  }

  async function handleFocusSnooze() {
    if (!activeFocus) return;
    setFocusBusy(true);
    try {
      const actionNow = nowUtcIso();
      const res = await snoozeTask(db, activeFocus.task.id, { sessionId: activeFocus.session.sessionId, nowIso: actionNow });
      clearActiveFocusSession();
      setActiveFocus(null);
      await refreshTaskPools(actionNow);
      showUndo(`Snoozed "${activeFocus.task.title}" for 2h`, res.undo);
    } finally { setFocusBusy(false); }
  }

  async function handleLogInterrupted() {
    if (!interruptedFocus) return;
    setFocusBusy(true);
    try {
      const actionNow = nowUtcIso();
      const res = await logPartialFocusProgress(db, {
        taskId: interruptedFocus.task.id,
        elapsedMinutes: interruptedFocus.elapsedMinutes,
        sessionId: interruptedFocus.session.sessionId,
        nowIso: actionNow,
      });
      clearActiveFocusSession();
      setInterruptedFocus(null);
      setFirstFocusDone(true);
      await refreshTaskPools(actionNow);
      setStartedNotice(`Logged ${interruptedFocus.elapsedMinutes}m on "${res.task.title}" (${res.task.remaining_minutes}m remaining).`);
    } finally { setFocusBusy(false); }
  }

  function handleDiscardInterrupted() {
    clearActiveFocusSession();
    setInterruptedFocus(null);
  }

  async function handleUndo() {
    if (!undoBanner) return;
    clearUndoTimer();
    setUndoBusy(true);
    try {
      if (undoBanner.token.kind === 'block_exception') {
        await undoBlockException(db, undoBanner.token);
        setUndoBanner(null);
        setExceptions(await listBlockExceptions(db));
        setNowIso(nowUtcIso());
      } else if (undoBanner.token.kind === 'deadline_pushed') {
        await undoDeadlinePush(db, undoBanner.token);
        setUndoBanner(null);
        await refreshTaskPools();
      } else if (undoBanner.token.kind === 'movement_event') {
        await undoMovementEvent(db, undoBanner.token);
        setUndoBanner(null);
        await refreshTaskPools();
      } else {
        await undoTaskAction(db, undoBanner.token);
        setUndoBanner(null);
        await refreshTaskPools();
      }
    } finally {
      setUndoBusy(false);
    }
  }

  async function handleCancelClass() {
    if (!activeClassPill) return;
    const target = activeClassPill;
    setExceptionBusy(true);
    try {
      const actionNow = nowUtcIso();
      const res = await cancelBlockForDate(db, {
        fixedBlockId: target.fixedBlockId, exceptionDate: target.exceptionDate, nowIso: actionNow,
      });
      setExceptions(await listBlockExceptions(db));
      setNowIso(actionNow);
      setManualOverride(null);
      setExceptionSheetOpen(false);
      setStartedNotice(null);
      showUndo(`Canceled "${target.title}" for today`, res.undo);
    } finally { setExceptionBusy(false); }
  }

  async function handleDelayClass(delayMinutes: number) {
    if (!activeClassPill) return;
    const target = activeClassPill;
    setExceptionBusy(true);
    try {
      const actionNow = nowUtcIso();
      const res = await rescheduleBlockForDate(db, {
        fixedBlockId: target.fixedBlockId, exceptionDate: target.exceptionDate, delayMinutes, nowIso: actionNow,
      });
      setExceptions(await listBlockExceptions(db));
      setNowIso(actionNow);
      setManualOverride(null);
      setExceptionSheetOpen(false);
      setStartedNotice(null);
      showUndo(`Moved "${target.title}" to ${res.record.new_start_time}-${res.record.new_end_time}`, res.undo);
    } finally { setExceptionBusy(false); }
  }

  async function handlePushDeadline(draft: DeadlineDraft) {
    if (!deadlineTask) return;
    const target = deadlineTask;
    setDeadlineBusy(true);
    try {
      const actionNow = nowUtcIso();
      const res = await pushTaskDeadline(db, target.id, draft, { timeZone, nowIso: actionNow });
      setDeadlineTask(null);
      setStartedNotice(null);
      await refreshTaskPools(actionNow);
      const dueParts = toLocalParts(res.newDueAt, timeZone);
      showUndo(`Pushed "${target.title}" to ${dueParts.date} ${dueParts.time}`, res.undo);
    } finally { setDeadlineBusy(false); }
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

  function handleOpenBacklog(filter: BacklogFilter = 'open') {
    setBacklogFilter(filter);
    setActiveTab('backlog');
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
    const [nextBlocks, nextExceptions] = await Promise.all([listFixedBlocks(db), listBlockExceptions(db)]);
    setBlocks(nextBlocks);
    setExceptions(nextExceptions);
  }

  async function handleCreateTask(draft: QuickCaptureDraft) {
    await createQuickTask(db, draft);
    await refreshTaskPools();
  }

  async function handleCreateGoal(draft: GoalDraft) {
    const actionNow = nowUtcIso();
    const res = await createSpacedGoal(db, draft, { timeZone, nowIso: actionNow });
    setGoals(await listGoals(db));
    await refreshTaskPools(actionNow);
    setStartedNotice(res.spacingNotice ?? `Created "${res.goal.title}" (${res.goal.total_sessions} spaced sessions).`);
  }

  async function handleCreateCourse(draft: CourseDraft) {
    const created = await createCourse(db, draft);
    setCourses(await listCourses(db));
    return created;
  }

  async function handleSaveSleepAnchors(draft: SleepAnchorDraft) {
    const res = await saveSleepAnchors(db, draft);
    setSettings(res.settings);
    setSleepSetupDone(true);
    setSleepEditorOpen(false);
    setStartedNotice(
      `Sleep anchors saved (${res.settings.target_bedtime} bedtime \u00b7 ${res.settings.anchor_wake_earliest}-${res.settings.anchor_wake_latest} wake).`,
    );
  }

  async function handleCompleteOnboarding(input: Pick<OnboardingContextInput, 'nextClass' | 'tasks'>) {
    const actionNow = nowUtcIso();
    const res = await completeOnboardingContext(db, { ...input, timeZone, nowIso: actionNow });
    setSettings(res.settings);
    if (res.addedBlock) setBlocks(await listFixedBlocks(db));
    await refreshTaskPools(actionNow);
    setStartedNotice(null);
  }

  async function handleExportBackup() {
    try {
      return await exportBackupJson(db, nowUtcIso());
    } catch (err: unknown) {
      logSafeError(err, 'db', 'BACKUP_EXPORT_FAILED');
      throw err;
    }
  }

  async function handleRestoreBackup(payload: RaquoBackupPayload) {
    try {
      const counts = await restoreBackupAtomically(db, payload);
      clearActiveFocusSession();
      clearUndoTimer();
      setUndoBanner(null);
      setActiveFocus(null);
      setBusyTaskId(null);
      setManualOverride(null);
      setActiveTab('now');
      setBacklogFilter('open');
      setCaptureOpen(false);
      setExceptionSheetOpen(false);
      setDeadlineTask(null);
      setSleepEditorOpen(false);
      setSettingsOpen(false);
      setSleepSetupDone(false);
      setStorageReminderDismissed(isStorageReminderDismissed());
      applyWorkspaceSnapshot(await loadWorkspaceSnapshot(nowUtcIso(), timeZone));
      const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
      setStartedNotice(`Restored backup (${total} records across all local tables).`);
    } catch (err: unknown) {
      logSafeError(err, 'db', 'BACKUP_RESTORE_FAILED');
      throw err;
    }
  }

  async function handleEraseAllData() {
    try {
      await eraseAllLocalData({ confirmedBothSteps: true, database: db });
      const resetNow = nowUtcIso();
      await db.open();
      const freshSettings = await ensureUserSettings(db, resetNow);
      clearUndoTimer();
      setUndoBanner(null);
      setSettings(freshSettings);
      setBlocks([]);
      setExceptions([]);
      setCourses([]);
      setGoals([]);
      setTasks([]);
      setAllTasks([]);
      setSnoozedTasks([]);
      setTodayEvents([]);
      setLatestSessionId(null);
      setBusyTaskId(null);
      setActiveTab('now');
      setBacklogFilter('open');
      setStartedNotice(null);
      setActiveFocus(null);
      setInterruptedFocus(null);
      setEnergy('medium');
      setContextTag('campus');
      setManualOverride(null);
      setCaptureOpen(false);
      setExceptionSheetOpen(false);
      setDeadlineTask(null);
      setSleepEditorOpen(false);
      setSettingsOpen(false);
      setSleepSetupDone(false);
      setFirstFocusDone(false);
      setStorageReport(null);
      setStorageReminderDismissed(false);
      setNowIso(resetNow);
    } catch (err: unknown) {
      logSafeError(err, 'db', 'ERASE_ALL_FAILED');
      throw err;
    }
  }

  const courseById = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses]);
  const goalsById = useMemo(() => new Map(goals.map((g) => [g.id, g])), [goals]);
  const todayLocalDate = useMemo(() => localDateOf(nowIso, timeZone), [nowIso, timeZone]);
  const backlog = useMemo(() => partitionBacklogTasks(allTasks, nowIso), [allTasks, nowIso]);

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

  if (activeFocus) {
    const focusCourse = activeFocus.task.course_id !== null ? courseById.get(activeFocus.task.course_id) : undefined;
    return (
      <FocusTimer
        session={activeFocus.session} task={activeFocus.task} course={focusCourse} busy={focusBusy}
        onTogglePause={handleToggleFocusPause}
        onMarkDone={() => { void handleFocusDone(); }}
        onLogPartial={() => { void handleFocusPartial(); }}
        onSnooze={() => { void handleFocusSnooze(); }}
      />
    );
  }

  const sleepAnchorDraft: SleepAnchorDraft | null = settings ? {
    target_bedtime: settings.target_bedtime,
    anchor_wake_earliest: settings.anchor_wake_earliest,
    anchor_wake_latest: settings.anchor_wake_latest,
    default_commute_mins: settings.default_commute_mins,
  } : null;

  if (settings && sleepAnchorDraft && settings.onboarding_completed === 0 && !sleepSetupDone && !interruptedFocus) {
    return (
      <>
        <SleepAnchorSetup
          key={settings.updated_at} mode="onboarding" initial={sleepAnchorDraft}
          onSave={handleSaveSleepAnchors} onOpenRestore={() => setSettingsOpen(true)}
        />
        {settingsOpen && (
          <SettingsSheet
            onboardingMode sleepSummary={null} onEditSleepAnchors={() => setSettingsOpen(false)}
            onExportBackup={handleExportBackup} onRestoreBackup={handleRestoreBackup}
            onEraseAllData={handleEraseAllData} onClose={() => setSettingsOpen(false)}
          />
        )}
      </>
    );
  }

  if (settings && settings.onboarding_completed === 0 && sleepSetupDone && !interruptedFocus) {
    return (
      <OnboardingContextStep
        sleepSummary={`${settings.target_bedtime} bedtime \u00b7 ${settings.anchor_wake_earliest}-${settings.anchor_wake_latest} wake`}
        onComplete={handleCompleteOnboarding}
        onBack={() => setSleepSetupDone(false)}
      />
    );
  }

  return (
    <main className="app-shell">
      <header className="header-row app-topbar">
        <span className="badge">Raquo &raquo; Offline PWA</span>
        <div className="row-actions">
          <button className="btn-ghost" type="button" aria-label="Open Settings" onClick={() => setSettingsOpen(true)}>
            Settings
          </button>
          <button className="btn-primary" type="button" aria-label="Open Quick Capture" onClick={() => setCaptureOpen(true)}>
            + Quick Capture
          </button>
        </div>
      </header>
      <nav className="view-nav" aria-label="Primary views">
        <button type="button" className={activeTab === 'now' ? 'seg-btn active' : 'seg-btn'} aria-current={activeTab === 'now' ? 'page' : undefined} onClick={() => setActiveTab('now')}>
          Now
        </button>
        <button type="button" className={activeTab === 'backlog' ? 'seg-btn active' : 'seg-btn'} aria-current={activeTab === 'backlog' ? 'page' : undefined} onClick={() => setActiveTab('backlog')}>
          Backlog ({backlog.counts.open + backlog.counts.snoozed})
        </button>
        <button type="button" className={activeTab === 'schedule' ? 'seg-btn active' : 'seg-btn'} aria-current={activeTab === 'schedule' ? 'page' : undefined} onClick={() => setActiveTab('schedule')}>
          Schedule
        </button>
      </nav>
      {startedNotice && (
        <div className="notice notice-row" role="status" aria-live="polite">
          <span>{startedNotice}</span>
          <button type="button" className="btn-ghost snackbar-close" onClick={() => setStartedNotice(null)}>Close</button>
        </div>
      )}
      {activeTab === 'now' && (
        <>
          <CheckInBar
            energy={energy} contextTag={contextTag} gapBadge={gapBadge} activeClassPill={activeClassPill}
            onSelectEnergy={handleSelectEnergy} onSelectContext={handleSelectContext}
            onSetOverride={handleSetOverride} onOpenClassException={() => setExceptionSheetOpen(true)}
          />
          <NowDeck
            guardrailCard={guardedDeck.guardrailCard} guardrailBusy={guardrailBusy}
            movementCard={guardedDeck.movementCard} movementBusy={movementBusy}
            cards={guardedDeck.taskCards} coursesById={courseById} goalsById={goalsById} nowIso={nowIso} timeZone={timeZone}
            isUsableGap={gapBadge.isUsable} openTaskCount={tasks.length} snoozedCount={snoozedTasks.length} busyTaskId={busyTaskId}
            onOpenCapture={() => setCaptureOpen(true)} onStart={handleStart} onDone={handleDone}
            onNotNow={handleNotNow} onPushDeadline={setDeadlineTask} onLogBreak={(mins) => { void handleLogRecoveryBreak(mins); }}
            onWindDown={handleWindDown} onCompleteMovement={(card) => { void handleCompleteMovement(card); }}
            onDismissMovement={(card) => { void handleDismissMovement(card); }} onOpenBacklog={handleOpenBacklog}
          />
          {storageReport && shouldShowStorageReminder({
            onboardingCompleted: settings?.onboarding_completed === 1, firstFocusDone,
            report: storageReport, dismissed: storageReminderDismissed,
          }) && (
            <StoragePersistenceBanner
              report={storageReport} onOpenBackup={() => setSettingsOpen(true)}
              onDismiss={() => { dismissStorageReminder(); setStorageReminderDismissed(true); }}
            />
          )}
        </>
      )}
      {activeTab === 'backlog' && (
        <BacklogView
          partitions={backlog} activeFilter={backlogFilter} onChangeFilter={setBacklogFilter}
          coursesById={courseById} timeZone={timeZone} guardrailActive={guardedDeck.state.suppressHighEnergyStudy}
          busyTaskId={busyTaskId} onStartTask={(task) => { void handleStartBacklogTask(task); }}
          onCompleteTask={(task) => { void handleCompleteTask(task); }} onPushDeadline={setDeadlineTask} onUnsnooze={handleUnsnooze}
          onOpenCapture={() => setCaptureOpen(true)}
        />
      )}
      {activeTab === 'schedule' && (
        <>
          <section className="status-card" aria-label="Today's free gaps">
            <div className="header-row">
              <h1>Today&apos;s free windows</h1>
              {settings && (
                <button className="btn-ghost" type="button" onClick={() => setSleepEditorOpen(true)}>
                  Sleep anchors
                </button>
              )}
            </div>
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
          {!firstFocusDone && blocks.length === 0 && (
            <p className="notice">You can start a focus block on Now first, or add your Mon-Sun fixed blocks below anytime.</p>
          )}
          <WeeklySchedule blocks={blocks} onSave={handleSave} onToggleActive={handleToggleActive} onDelete={handleDelete} />
        </>
      )}
      {captureOpen && (
        <QuickCaptureSheet
          courses={courses} todayDate={todayLocalDate}
          onCreateTask={handleCreateTask} onCreateGoal={handleCreateGoal}
          onCreateCourse={handleCreateCourse} onClose={() => setCaptureOpen(false)}
        />
      )}
      {undoBanner && (
        <UndoSnackbar message={undoBanner.message} busy={undoBusy} onUndo={handleUndo} onDismiss={dismissUndo} />
      )}
      {interruptedFocus && (
        <FocusRecoveryPrompt
          prompt={interruptedFocus} busy={focusBusy}
          onLog={() => { void handleLogInterrupted(); }} onDiscard={handleDiscardInterrupted}
        />
      )}
      {sleepEditorOpen && sleepAnchorDraft && (
        <SleepAnchorSetup
          mode="edit" initial={sleepAnchorDraft}
          onSave={handleSaveSleepAnchors} onClose={() => setSleepEditorOpen(false)}
        />
      )}
      {exceptionSheetOpen && activeClassPill && (
        <ClassExceptionSheet
          pill={activeClassPill} busy={exceptionBusy}
          onCancelClass={() => { void handleCancelClass(); }}
          onDelayClass={(mins) => { void handleDelayClass(mins); }}
          onClose={() => setExceptionSheetOpen(false)}
        />
      )}
      {deadlineTask && (
        <DeadlinePushedSheet
          key={deadlineTask.id} task={deadlineTask} nowIso={nowIso} timeZone={timeZone} busy={deadlineBusy}
          onSave={handlePushDeadline} onClose={() => setDeadlineTask(null)}
        />
      )}
      {settingsOpen && (
        <SettingsSheet
          sleepSummary={settings ? `${settings.target_bedtime} bedtime \u00b7 ${settings.anchor_wake_earliest}-${settings.anchor_wake_latest} wake` : null}
          storageReport={storageReport}
          onEditSleepAnchors={() => setSleepEditorOpen(true)}
          onExportBackup={handleExportBackup}
          onRestoreBackup={handleRestoreBackup}
          onEraseAllData={handleEraseAllData}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </main>
  );
}
