import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, Compass, Layers, Moon, Plus, Settings, X } from 'lucide-react';
import { ArrivalCheckIn } from './components/ArrivalCheckIn';
import { BacklogView } from './components/BacklogView';
import { ClassExceptionSheet } from './components/ClassExceptionSheet';
import { DeadlinePushedSheet } from './components/DeadlinePushedSheet';
import { EditBacklogSheet, type EditingBacklogTarget } from './components/EditBacklogSheet';
import { FocusRecoveryPrompt } from './components/FocusRecoveryPrompt';
import { FocusTimer } from './components/FocusTimer';
import { NowDeck } from './components/NowDeck';
import { OnboardingContextStep } from './components/OnboardingContextStep';
import { PicksContextRibbon } from './components/PicksContextRibbon';
import { QuickCaptureSheet } from './components/QuickCaptureSheet';
import { RaquoBrandMark, RaquoMascot } from './components/RaquoMascot';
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
import {
  createCourse, listCourses, selectScheduleCourses, syncCoursesForScheduleClasses,
} from './db/courses';
import { db, ensureUserSettings } from './db/database';
import {
  pushTaskDeadline, undoDeadlinePush, type DeadlineDraft, type DeadlinePushUndoToken,
} from './db/deadlines';
import {
  listFixedBlocks, removeFixedBlock, saveFixedBlock, saveFixedBlocksForDays,
  toggleFixedBlockActive, type FixedBlockDraft,
} from './db/fixedBlocks';
import {
  completeFocusSession, detectInterruptedFocusSession, logPartialFocusProgress, type InterruptedFocusPrompt,
} from './db/focusSessions';
import { createSpacedGoal, listGoals, removeGoal, updateGoal, type GoalEditDraft } from './db/goals';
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
import {
  createQuickTask, listEligibleOpenTasks, removeTask, updateQuickTask, type QuickCaptureDraft,
} from './db/tasks';
import { getLatestTriageSession, recordTriageSession } from './db/triageSessions';
import type {
  BinaryFlag, BlockException, ContextTag, Course, DayOfWeek, EnergyLevel, FixedBlock, Goal, Task, TaskEvent, TriageSession, UserSettings,
} from './db/types';
import { getUserSettings, saveSleepAnchors } from './db/userSettings';
import {
  completeContextInCheckIn, createInitialAppFlow, goBackToEnergyStep, reopenArrivalCheckIn,
  selectEnergyInCheckIn, selectFloatingNavTab, skipCheckInToWorkspace, type AppFlowState,
} from './engine/appFlow';
import { selectCurrentOrUpcomingBlock } from './engine/blockExceptions';
import { computeCurrentGapBadge } from './engine/checkin';
import {
  clearActiveFocusSession, computeElapsedFocusMinutes, createActiveFocusSession, pauseFocusSession,
  resumeFocusSession, saveActiveFocusSession, type ActiveFocusSession,
} from './engine/focusTimer';
import { buildTodayWindowTimeline, computeTodayFreeGaps } from './engine/gaps';
import type { GoalDraft } from './engine/goalChunker';
import { buildGuardedNowDeck } from './engine/guardrails';
import type { MovementCard } from './engine/movement';
import type { SleepAnchorDraft } from './engine/sleepAnchors';
import { applyDocumentTheme, persistTheme, readStoredTheme, type RaquoTheme } from './engine/theme';
import {
  addLocalDays, formatTime12h, formatTimeRange12h, getDeviceTimeZone, localDateOf, nowUtcIso, toLocalParts,
  type UtcIso,
} from './engine/time';
import type { NowCard } from './engine/triage';
import {
  buildBacklogDisplayModel, isGoalSessionUnlocked,
  type AppTab, type BacklogFilter, type BacklogGoalGroupEntry,
} from './engine/views';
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
    settings, initialBlocks, exceptions, initialCourses, goals, tasks,
    snoozedTasks, allTasks, todayEvents, latestSession, interrupted, firstFocusDone,
  ] = await Promise.all([
    getUserSettings(db), listFixedBlocks(db), listBlockExceptions(db),
    listCourses(db), listGoals(db), listEligibleOpenTasks(db, currentNow), listSnoozedOpenTasks(db, currentNow),
    db.tasks.toArray(), listTodayTaskEvents(db, currentNow, timeZone),
    getLatestTriageSession(db), detectInterruptedFocusSession(db, { nowIso: currentNow }), hasCompletedFirstFocusBlock(db),
  ]);

  let blocks = initialBlocks;
  let courses = initialCourses;
  const courseIds = new Set(courses.map((c) => c.id));
  const needsCourseSync = blocks.some(
    (b) => b.block_type === 'class' && (b.course_id === null || !courseIds.has(b.course_id)),
  );
  if (needsCourseSync) {
    await syncCoursesForScheduleClasses(db, currentNow);
    [blocks, courses] = await Promise.all([listFixedBlocks(db), listCourses(db)]);
  }

  return {
    settings, blocks, exceptions, courses, goals, tasks,
    allTasks, snoozedTasks, todayEvents, latestSession, interrupted, firstFocusDone, loadedAt: currentNow,
  };
}

async function seedAutostartSampleIfNeeded(currentNow: UtcIso, timeZone: string): Promise<void> {
  const existingSettings = await getUserSettings(db);
  if (existingSettings.onboarding_completed === 1) return;
  const todayDate = localDateOf(currentNow, timeZone);
  const csCourse = await createCourse(db, { code: 'CS201', name: 'Data Structures & Algorithms', color_hex: '#465CA8' });
  await createQuickTask(db, {
    title: 'Read CS201 Chapter 4 notes',
    domain: 'study',
    course_id: csCourse.id,
    est_minutes: 30,
    energy_level: 'medium',
    context_tag: 'any',
    priority_weight: 'high',
    first_tiny_step: 'Open Chapter 4 slides and write 3 bullet questions from pages 1–4.',
    is_heavy: 0,
  });
  await createQuickTask(db, {
    title: 'Submit scholarship renewal form',
    domain: 'errand',
    course_id: null,
    est_minutes: 15,
    energy_level: 'low',
    context_tag: 'any',
    priority_weight: 'medium',
    first_tiny_step: 'Open the registrar portal and check which PDF attachment is needed.',
    is_heavy: 0,
  });
  await createSpacedGoal(
    db,
    {
      title: 'Algorithms Midterm',
      goal_type: 'exam',
      total_est_minutes: 210,
      due_date: addLocalDays(todayDate, 7),
      course_id: csCourse.id,
      first_tiny_step: 'Sketch one recursion tree example from Lecture 3.',
    },
    { timeZone, nowIso: currentNow },
  );
  await completeOnboardingContext(db, {
    nextClass: { title: 'CS201 Lecture', start_time: '14:00', end_time: '15:30', location_tag: 'campus' },
    tasks: [],
    timeZone,
    nowIso: currentNow,
  });
}

export function App() {
  const timeZone = useMemo(() => getDeviceTimeZone(), []);
  const [theme, setTheme] = useState<RaquoTheme>(() => readStoredTheme());
  const [hideTitles, setHideTitles] = useState(false);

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
  const [flow, setFlow] = useState<AppFlowState>(() => createInitialAppFlow('medium', 'campus'));
  const [backlogFilter, setBacklogFilter] = useState<BacklogFilter>('open');
  const [undoBusy, setUndoBusy] = useState(false);
  const [undoBanner, setUndoBanner] = useState<{ message: string; token: UndoToken } | null>(null);
  const [exceptionSheetOpen, setExceptionSheetOpen] = useState(false);
  const [exceptionBusy, setExceptionBusy] = useState(false);
  const [deadlineTask, setDeadlineTask] = useState<Task | null>(null);
  const [deadlineBusy, setDeadlineBusy] = useState(false);
  const [editingBacklog, setEditingBacklog] = useState<EditingBacklogTarget | null>(null);
  const [startedNotice, setStartedNotice] = useState<string | null>(null);
  const [activeFocus, setActiveFocus] = useState<{ session: ActiveFocusSession; task: Task } | null>(null);
  const [interruptedFocus, setInterruptedFocus] = useState<InterruptedFocusPrompt | null>(null);
  const [focusBusy, setFocusBusy] = useState(false);
  const undoTimerRef = useRef<number | null>(null);
  const scrollViewportRef = useRef<HTMLDivElement | null>(null);
  const [manualOverride, setManualOverride] = useState<number | null>(null);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sleepSetupDone, setSleepSetupDone] = useState(false);
  const [sleepEditorOpen, setSleepEditorOpen] = useState(false);
  const [firstFocusDone, setFirstFocusDone] = useState(false);
  const [storageReport, setStorageReport] = useState<StoragePersistenceReport | null>(null);
  const [storageReminderDismissed, setStorageReminderDismissed] = useState<boolean>(() => isStorageReminderDismissed());
  const [nowIso, setNowIso] = useState<string>(() => nowUtcIso());

  const { activeTab, energy, contextTag } = flow;

  useEffect(() => {
    scrollViewportRef.current?.scrollTo({ top: 0 });
  }, [activeTab]);

  const handleChangeTheme = useCallback((next: RaquoTheme) => {
    setTheme(next);
    persistTheme(next);
    applyDocumentTheme(next);
  }, []);

  const triggerCalmCelebration = useCallback(() => {
    // Reserved for subtle calm feedback after completing a move or break.
  }, []);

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
    const nextEnergy = snap.latestSession?.energy_level ?? 'medium';
    const nextContext = !snap.latestSession || snap.latestSession.context_tag === 'any'
      ? 'campus'
      : snap.latestSession.context_tag;
    setFlow((prev) => ({
      ...prev,
      energy: nextEnergy,
      contextTag: nextContext,
    }));
  }, []);

  useEffect(() => {
    applyDocumentTheme(theme);
  }, [theme]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      if (deadlineTask) setDeadlineTask(null);
      else if (editingBacklog) setEditingBacklog(null);
      else if (exceptionSheetOpen) setExceptionSheetOpen(false);
      else if (sleepEditorOpen) setSleepEditorOpen(false);
      else if (captureOpen) setCaptureOpen(false);
      else if (settingsOpen) setSettingsOpen(false);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [captureOpen, deadlineTask, editingBacklog, exceptionSheetOpen, settingsOpen, sleepEditorOpen]);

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
      if (new URLSearchParams(window.location.search).get('autostart') === '1') {
        await seedAutostartSampleIfNeeded(bootNow, timeZone);
      }
      const snap = await loadWorkspaceSnapshot(bootNow, timeZone);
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
      nowIso, timeZone, targetBedtime: settings.target_bedtime,
      anchorWakeEarliest: settings.anchor_wake_earliest, fixedBlocks: blocks, exceptions,
    }) : null
  ), [settings, nowIso, timeZone, blocks, exceptions]);

  const todayWindowTimeline = useMemo(() => (
    today && settings ? buildTodayWindowTimeline(today, settings.target_bedtime) : []
  ), [today, settings]);

  const gapBadge = useMemo(() => computeCurrentGapBadge({
    nowIso, timeZone, targetBedtime: settings?.target_bedtime ?? '23:30',
    anchorWakeEarliest: settings?.anchor_wake_earliest,
    fixedBlocks: blocks, exceptions, manualOverrideMinutes: manualOverride,
  }), [settings, nowIso, timeZone, blocks, exceptions, manualOverride]);

  const activeClassPill = useMemo(
    () => selectCurrentOrUpcomingBlock({ nowIso, timeZone, fixedBlocks: blocks, exceptions }),
    [nowIso, timeZone, blocks, exceptions],
  );

  const unlockedEligibleTasks = useMemo(
    () => tasks.filter((task) => isGoalSessionUnlocked(task, allTasks)),
    [tasks, allTasks],
  );

  const guardedDeck = useMemo(
    () => buildGuardedNowDeck({
      tasks: unlockedEligibleTasks, allTasks, events: todayEvents, courses, nowIso, timeZone,
      targetBedtime: settings?.target_bedtime ?? '23:30',
      anchorWakeEarliest: settings?.anchor_wake_earliest,
      energy, contextTag, availableMinutes: gapBadge.effectiveMinutes, isUsableGap: gapBadge.isUsable,
    }),
    [unlockedEligibleTasks, allTasks, todayEvents, courses, nowIso, timeZone, settings?.target_bedtime, settings?.anchor_wake_earliest, energy, contextTag, gapBadge.effectiveMinutes, gapBadge.isUsable],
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
    setTasks((prev) => prev.filter((t) => t.id !== card.task.id));
    try {
      const actionNow = nowUtcIso();
      const res = await snoozeTask(db, card.task.id, { sessionId: latestSessionId, nowIso: actionNow });
      setStartedNotice(null);
      await refreshTaskPools(actionNow);
      showUndo(`Snoozed "${card.task.title}" for 2h`, res.undo);
    } catch (err: unknown) {
      logSafeError(err, 'db', 'SNOOZE_TASK_FAILED');
      await refreshTaskPools();
    } finally {
      setBusyTaskId(null);
    }
  }

  async function handleCompleteTask(task: Task) {
    setBusyTaskId(task.id);
    setTasks((prev) => prev.filter((t) => t.id !== task.id));
    try {
      const actionNow = nowUtcIso();
      const res = await completeTask(db, task.id, { sessionId: latestSessionId, nowIso: actionNow });
      setStartedNotice(null);
      await refreshTaskPools(actionNow);
      triggerCalmCelebration();
      showUndo(`Marked "${task.title}" done`, res.undo);
    } catch (err: unknown) {
      logSafeError(err, 'db', 'COMPLETE_TASK_FAILED');
      await refreshTaskPools();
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
    if (!isGoalSessionUnlocked(card.task, allTasks)) return;
    const actionNow = nowUtcIso();
    launchFocusTimer(card.task, Math.max(1, Math.min(600, Math.round(card.suggestedMinutes))), actionNow);
    try {
      const ev = await startTaskAction(db, card.task.id, { sessionId: latestSessionId, nowIso: actionNow });
      setTodayEvents((prev) => [...prev, ev]);
    } catch (err: unknown) {
      logSafeError(err, 'db', 'START_TASK_EVENT_FAILED');
    }
  }

  async function handleStartBacklogTask(task: Task) {
    if (!isGoalSessionUnlocked(task, allTasks)) return;
    const actionNow = nowUtcIso();
    const course = task.course_id !== null ? courseById.get(task.course_id) : undefined;
    const mult = course && Number.isFinite(course.ema_time_multiplier) && course.ema_time_multiplier > 0
      ? course.ema_time_multiplier : 1;
    launchFocusTimer(task, Math.max(1, Math.min(600, Math.round(task.remaining_minutes * mult))), actionNow);
    try {
      const res = await startTaskWithOverride(db, task.id, {
        sessionId: latestSessionId, nowIso: actionNow, guardrailActive: guardedDeck.state.suppressHighEnergyStudy,
      });
      setTodayEvents((prev) => [...prev, ...(res.overrideEvent ? [res.overrideEvent] : []), res.startedEvent]);
    } catch (err: unknown) {
      logSafeError(err, 'db', 'START_BACKLOG_TASK_EVENT_FAILED');
    }
  }

  async function handleLogRecoveryBreak(minutes: number) {
    setGuardrailBusy(true);
    try {
      const actionNow = nowUtcIso();
      await logRecoveryBreak(db, { minutes, sessionId: latestSessionId, nowIso: actionNow });
      await refreshTaskPools(actionNow);
      triggerCalmCelebration();
      setStartedNotice(`Logged ${minutes}m recovery break. Ready whenever you are.`);
    } finally {
      setGuardrailBusy(false);
    }
  }

  function handleWindDown() {
    setStartedNotice(`Wind-down started ahead of your ${formatTime12h(settings?.target_bedtime ?? '23:30')} bedtime. Tomorrow's tasks can wait.`);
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
      triggerCalmCelebration();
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
      triggerCalmCelebration();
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
      triggerCalmCelebration();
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
      triggerCalmCelebration();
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
      showUndo(`Moved "${target.title}" to ${formatTimeRange12h(res.record.new_start_time ?? target.startTime, res.record.new_end_time ?? target.endTime)}`, res.undo);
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
      showUndo(`Pushed "${target.title}" to ${dueParts.date} ${formatTime12h(dueParts.time)}`, res.undo);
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
    setFlow((prev) => selectFloatingNavTab(prev, 'backlog'));
  }

  function handleNavigateTab(tab: AppTab) {
    setFlow((prev) => selectFloatingNavTab(prev, tab));
  }

  function handleArrivalSelectEnergy(next: EnergyLevel) {
    setFlow((prev) => selectEnergyInCheckIn(prev, next));
  }

  function handleArrivalSelectContext(next: ContextTag) {
    setFlow((prev) => completeContextInCheckIn(prev, next));
    logCheckIn(energy, next, manualOverride);
  }

  function handleArrivalBackToEnergy() {
    setFlow((prev) => goBackToEnergyStep(prev));
  }

  function handleArrivalSkip() {
    setFlow((prev) => skipCheckInToWorkspace(prev, 'backlog'));
  }

  function handleReopenCheckIn() {
    setFlow((prev) => reopenArrivalCheckIn(prev));
  }

  function handleSetOverride(next: number | null) {
    setManualOverride(next);
    logCheckIn(energy, contextTag, next);
  }

  async function handleSave(draft: FixedBlockDraft, editingId?: number) {
    const res = await saveFixedBlock(db, draft, editingId);
    const [nextBlocks, nextCourses] = await Promise.all([listFixedBlocks(db), listCourses(db)]);
    setBlocks(nextBlocks);
    setCourses(nextCourses);
    return res;
  }

  async function handleSaveBatch(draft: Omit<FixedBlockDraft, 'day_of_week'>, days: readonly DayOfWeek[]) {
    const res = await saveFixedBlocksForDays(db, draft, days);
    const [nextBlocks, nextCourses] = await Promise.all([listFixedBlocks(db), listCourses(db)]);
    setBlocks(nextBlocks);
    setCourses(nextCourses);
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

  async function handleUpdateTask(taskId: number, draft: QuickCaptureDraft) {
    const updated = await updateQuickTask(db, taskId, draft);
    await refreshTaskPools();
    setStartedNotice(`Updated "${updated.title}".`);
  }

  async function handleDeleteTask(task: Task) {
    await removeTask(db, task.id);
    await refreshTaskPools();
    setStartedNotice(`Deleted "${task.title}" from Backlog.`);
  }

  async function handleCreateGoal(draft: GoalDraft) {
    const actionNow = nowUtcIso();
    const res = await createSpacedGoal(db, draft, { timeZone, nowIso: actionNow });
    setGoals(await listGoals(db));
    await refreshTaskPools(actionNow);
    setStartedNotice(res.spacingNotice ?? `Created "${res.goal.title}" (${res.goal.total_sessions} spaced sessions).`);
  }

  async function handleUpdateGoal(goalId: number, draft: GoalEditDraft) {
    const updated = await updateGoal(db, goalId, draft, { timeZone });
    setGoals(await listGoals(db));
    await refreshTaskPools();
    setStartedNotice(`Updated "${updated.title}".`);
  }

  async function handleDeleteGoal(group: BacklogGoalGroupEntry) {
    await removeGoal(db, group.goalId);
    setGoals(await listGoals(db));
    await refreshTaskPools();
    setStartedNotice(`Deleted "${group.title}" and its split sessions.`);
  }

  async function handleSaveSleepAnchors(draft: SleepAnchorDraft) {
    const res = await saveSleepAnchors(db, draft);
    setSettings(res.settings);
    setSleepSetupDone(true);
    setSleepEditorOpen(false);
    setStartedNotice(
      `Sleep anchors saved (${formatTime12h(res.settings.target_bedtime)} bedtime \u00b7 ${formatTimeRange12h(res.settings.anchor_wake_earliest, res.settings.anchor_wake_latest)} wake).`,
    );
  }

  async function handleCompleteOnboarding(input: Pick<OnboardingContextInput, 'nextClass' | 'tasks'>) {
    const actionNow = nowUtcIso();
    const res = await completeOnboardingContext(db, { ...input, timeZone, nowIso: actionNow });
    setSettings(res.settings);
    if (res.addedBlock) {
      const [nextBlocks, nextCourses] = await Promise.all([listFixedBlocks(db), listCourses(db)]);
      setBlocks(nextBlocks);
      setCourses(nextCourses);
    }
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
      setFlow((prev) => selectFloatingNavTab(prev, 'now'));
      setBacklogFilter('open');
      setCaptureOpen(false);
      setExceptionSheetOpen(false);
      setDeadlineTask(null);
      setEditingBacklog(null);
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
      setFlow(createInitialAppFlow('medium', 'campus'));
      setTheme('light');
      applyDocumentTheme('light');
      setHideTitles(false);
      setBacklogFilter('open');
      setStartedNotice(null);
      setActiveFocus(null);
      setInterruptedFocus(null);
      setManualOverride(null);
      setCaptureOpen(false);
      setExceptionSheetOpen(false);
      setDeadlineTask(null);
      setEditingBacklog(null);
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
  const scheduleCourses = useMemo(() => selectScheduleCourses(courses, blocks), [courses, blocks]);
  const goalsById = useMemo(() => new Map(goals.map((g) => [g.id, g])), [goals]);
  const todayLocalDate = useMemo(() => localDateOf(nowIso, timeZone), [nowIso, timeZone]);
  const backlogModel = useMemo(
    () => buildBacklogDisplayModel(allTasks, goals, nowIso),
    [allTasks, goals, nowIso],
  );
  const openAndSnoozedCount = backlogModel.counts.open + backlogModel.counts.snoozed;

  if (recovery) {
    return (
      <main className="onboarding-shell">
        <section className="surface-card flex flex-col gap-3" aria-label="Database recovery">
          <div className="flex items-center gap-4">
            <RaquoMascot mood="cozy" size="md" />
            <div>
              <p className="card-kicker" style={{ marginBottom: '0.2rem' }}>Local Data Protection</p>
              <h1>Storage upgrade paused</h1>
            </div>
          </div>
          <p>Raquo preserved your existing offline data after a local storage upgrade error ({recovery.errorName}).</p>
          {recovery.recoveryJson && (
            <button
              className="btn-primary"
              type="button"
              onClick={() => downloadRecovery(recovery.recoveryJson!, recovery.suggestedFilename ?? 'raquo-recovery.json')}
            >
              Download JSON Backup
            </button>
          )}
        </section>
      </main>
    );
  }

  if (settings === null) {
    return (
      <main className="onboarding-shell" aria-label="Loading Raquo">
        <div className="boot-loader">
          <RaquoBrandMark size={48} />
        </div>
      </main>
    );
  }

  if (activeFocus) {
    const focusCourse = activeFocus.task.course_id !== null ? courseById.get(activeFocus.task.course_id) : undefined;
    return (
      <FocusTimer
        session={activeFocus.session}
        task={activeFocus.task}
        course={focusCourse}
        busy={focusBusy}
        hideTitles={hideTitles}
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
          key={settings.updated_at}
          mode="onboarding"
          initial={sleepAnchorDraft}
          onSave={handleSaveSleepAnchors}
          onOpenRestore={() => setSettingsOpen(true)}
        />
        {settingsOpen && (
          <SettingsSheet
            onboardingMode
            theme={theme}
            onChangeTheme={handleChangeTheme}
            sleepSummary={null}
            onEditSleepAnchors={() => setSettingsOpen(false)}
            onExportBackup={handleExportBackup}
            onRestoreBackup={handleRestoreBackup}
            onEraseAllData={handleEraseAllData}
            onClose={() => setSettingsOpen(false)}
          />
        )}
      </>
    );
  }

  if (settings && settings.onboarding_completed === 0 && sleepSetupDone && !interruptedFocus) {
    return (
      <OnboardingContextStep
        sleepSummary={`${formatTime12h(settings.target_bedtime)} bedtime \u00b7 ${formatTimeRange12h(settings.anchor_wake_earliest, settings.anchor_wake_latest)} wake`}
        onComplete={handleCompleteOnboarding}
        onBack={() => setSleepSetupDone(false)}
      />
    );
  }

  if (settings && settings.onboarding_completed === 1 && flow.stage === 'checkin' && !interruptedFocus) {
    return (
      <>
        <ArrivalCheckIn
          step={flow.checkInStep}
          selectedEnergy={energy}
          selectedContext={contextTag}
          gapBadge={gapBadge}
          onSelectEnergy={handleArrivalSelectEnergy}
          onSelectContext={handleArrivalSelectContext}
          onBackToEnergy={handleArrivalBackToEnergy}
          onSkip={handleArrivalSkip}
          onOpenSettings={() => setSettingsOpen(true)}
        />
        {settingsOpen && (
          <SettingsSheet
            theme={theme}
            onChangeTheme={handleChangeTheme}
            sleepSummary={`${formatTime12h(settings.target_bedtime)} bedtime \u00b7 ${formatTimeRange12h(settings.anchor_wake_earliest, settings.anchor_wake_latest)} wake`}
            storageReport={storageReport}
            onEditSleepAnchors={() => setSleepEditorOpen(true)}
            onExportBackup={handleExportBackup}
            onRestoreBackup={handleRestoreBackup}
            onEraseAllData={handleEraseAllData}
            onClose={() => setSettingsOpen(false)}
          />
        )}
        {sleepEditorOpen && sleepAnchorDraft && (
          <SleepAnchorSetup
            mode="edit"
            initial={sleepAnchorDraft}
            onSave={handleSaveSleepAnchors}
            onClose={() => setSleepEditorOpen(false)}
          />
        )}
      </>
    );
  }

  return (
    <div className={`app-chrome${activeTab === 'now' ? ' picks-mode' : ''}`}>
      <header className="top-bar">
        <div className="top-bar-inner">
          {/* Left: Clean single-line brand lockup */}
          <button
            type="button"
            className="brand-lockup"
            aria-label="Raquo home"
            onClick={() => handleNavigateTab('now')}
          >
            <RaquoBrandMark size={32} />
            <span className="brand-wordmark">Raquo</span>
          </button>

          {/* Right: Icon-only Settings button (Settings is NOT in navigation) */}
          <div className="top-bar-action">
            <button
              type="button"
              className="top-icon-btn"
              aria-label="Settings"
              title="Settings"
              onClick={() => setSettingsOpen(true)}
            >
              <Settings size={20} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <div ref={scrollViewportRef} className="app-scroll-viewport">
        <main className={`app-main${activeTab === 'now' ? ' picks-fullscreen-main' : ''}`}>
        {startedNotice && (
          <div className="notice notice-row" role="status" aria-live="polite">
            <span>{startedNotice}</span>
            <button
              type="button"
              className="btn-ghost btn-icon"
              aria-label="Dismiss notice"
              onClick={() => setStartedNotice(null)}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        )}

        {activeTab === 'now' && (
          <div key="tab-now" className="picks-fullscreen-stage view-stage">
            <PicksContextRibbon
              energy={energy}
              contextTag={contextTag}
              gapBadge={gapBadge}
              activeClassPill={activeClassPill}
              hideTitles={hideTitles}
              onReopenCheckIn={handleReopenCheckIn}
              onSetOverride={handleSetOverride}
              onOpenClassException={() => setExceptionSheetOpen(true)}
              onToggleHideTitles={() => setHideTitles((prev) => !prev)}
            />

            <NowDeck
              guardrailCard={guardedDeck.guardrailCard}
              guardrailBusy={guardrailBusy}
              movementCard={guardedDeck.movementCard}
              movementBusy={movementBusy}
              cards={guardedDeck.taskCards}
              coursesById={courseById}
              goalsById={goalsById}
              nowIso={nowIso}
              timeZone={timeZone}
              isUsableGap={gapBadge.isUsable}
              openTaskCount={tasks.length}
              snoozedCount={snoozedTasks.length}
              busyTaskId={busyTaskId}
              hideTitles={hideTitles}
              onOpenCapture={() => setCaptureOpen(true)}
              onStart={handleStart}
              onDone={handleDone}
              onNotNow={handleNotNow}
              onPushDeadline={setDeadlineTask}
              onLogBreak={(mins) => { void handleLogRecoveryBreak(mins); }}
              onWindDown={handleWindDown}
              onCompleteMovement={(card) => { void handleCompleteMovement(card); }}
              onDismissMovement={(card) => { void handleDismissMovement(card); }}
              onOpenBacklog={handleOpenBacklog}
            />

            {storageReport && shouldShowStorageReminder({
              onboardingCompleted: settings?.onboarding_completed === 1,
              firstFocusDone,
              report: storageReport,
              dismissed: storageReminderDismissed,
            }) && (
              <StoragePersistenceBanner
                report={storageReport}
                onOpenBackup={() => setSettingsOpen(true)}
                onDismiss={() => { dismissStorageReminder(); setStorageReminderDismissed(true); }}
              />
            )}
          </div>
        )}

        {activeTab === 'backlog' && (
          <div key="tab-backlog" className="view-stage">
            <BacklogView
              model={backlogModel}
              activeFilter={backlogFilter}
              onChangeFilter={setBacklogFilter}
              coursesById={courseById}
              timeZone={timeZone}
              guardrailActive={guardedDeck.state.suppressHighEnergyStudy}
              busyTaskId={busyTaskId}
              hideTitles={hideTitles}
              onToggleHideTitles={() => setHideTitles((prev) => !prev)}
              onStartTask={(task) => { void handleStartBacklogTask(task); }}
              onCompleteTask={(task) => { void handleCompleteTask(task); }}
              onPushDeadline={setDeadlineTask}
              onUnsnooze={handleUnsnooze}
              onEditTask={(task) => setEditingBacklog({ kind: 'task', task })}
              onEditGoal={(group) => setEditingBacklog({ kind: 'goal', group })}
              onDeleteTask={handleDeleteTask}
              onDeleteGoal={handleDeleteGoal}
              onOpenCapture={() => setCaptureOpen(true)}
            />
          </div>
        )}

        {activeTab === 'schedule' && (
          <div key="tab-schedule" className="schedule-workspace view-stage">
            <aside className="now-rail" aria-label="Today's free windows">
              <section className="surface-card">
                <div className="flex items-center gap-3 mb-3">
                  <RaquoMascot mood={today && today.totalFreeMinutes > 0 ? 'steady' : 'sleepy'} size="sm" />
                  <div>
                    <h1 style={{ fontSize: '1.35rem', marginBottom: '0.15rem' }}>Today&apos;s windows</h1>
                    <p className="meta-sub">{timeZone}</p>
                  </div>
                </div>
                {today && settings ? (
                  <>
                    <p aria-live="polite" className="tabular-nums">
                      {today.nowMinute >= today.bedtimeCutoffMinute
                        ? `Past ${formatTime12h(settings.target_bedtime)} bedtime cutoff. Good time to wind down.`
                        : today.totalFreeMinutes > 0
                          ? `${formatMinutes(today.totalFreeMinutes)} free before your ${formatTime12h(settings.target_bedtime)} bedtime anchor.`
                          : `Scheduled through your ${formatTime12h(settings.target_bedtime)} bedtime anchor.`}
                    </p>
                    {todayWindowTimeline.length > 0 && (
                      <div className="window-list" aria-label="Today's free windows and scheduled blocks">
                        {todayWindowTimeline.map((item) => {
                          const timeRange = formatTimeRange12h(
                            toLocalParts(item.startIso, timeZone).time,
                            toLocalParts(item.endIso, timeZone).time,
                          );
                          if (item.kind === 'free') {
                            return (
                              <div
                                key={item.key}
                                className={`window-row window-row-free tabular-nums${item.isCurrent ? ' is-current' : ''}`}
                              >
                                <div className="window-row-head">
                                  <span className="window-row-kind window-kind-free">
                                    {item.isCurrent && <span className="window-live-dot" aria-hidden="true" />}
                                    <span>{item.label}</span>
                                  </span>
                                  <span className="window-row-duration window-duration-free">
                                    {formatMinutes(item.durationMinutes)} free
                                  </span>
                                </div>
                                <div className="window-row-time">{timeRange}</div>
                                <div className="window-row-context">{item.contextLabel}</div>
                              </div>
                            );
                          }
                          return (
                            <div
                              key={item.key}
                              className={`window-row window-row-busy tabular-nums${item.isCurrent ? ' is-current' : ''}`}
                            >
                              <div className="window-row-head">
                                <span className="window-row-kind window-kind-busy">
                                  {item.isCurrent && <span className="window-live-dot busy" aria-hidden="true" />}
                                  <span>{item.isCurrent ? `In progress · ${item.blockTypeLabel}` : item.blockTypeLabel}</span>
                                </span>
                                <span className="window-row-duration">
                                  {item.isCurrent
                                    ? `${formatMinutes(item.remainingMinutes)} left`
                                    : formatMinutes(item.durationMinutes)}
                                </span>
                              </div>
                              <div className="window-row-title">{item.title}</div>
                              <div className="window-row-context">
                                {timeRange} &middot; {item.locationLabel}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                ) : <p>Loading local schedule...</p>}
                {settings && (
                  <div className="row-actions" style={{ marginTop: '1rem' }}>
                    <button className="btn-ghost btn-compact" type="button" onClick={() => setSleepEditorOpen(true)}>
                      <Moon size={15} aria-hidden="true" />
                      <span>Sleep anchors</span>
                    </button>
                  </div>
                )}
              </section>
              {!firstFocusDone && blocks.length === 0 && (
                <p className="notice">
                  You can start a focus block on Now first, or add your Mon–Sun fixed blocks here anytime.
                </p>
              )}
            </aside>
            <WeeklySchedule
              blocks={blocks}
              onSave={handleSave}
              onSaveBatch={handleSaveBatch}
              onToggleActive={handleToggleActive}
              onDelete={handleDelete}
            />
          </div>
        )}
        </main>
      </div>

      {/* Floating Bottom Dock: Grouped Pill Nav + Separate Plus Icon Button side-by-side */}
      <div className="floating-dock">
        <nav className="floating-pill-nav" aria-label="Primary navigation">
          <button
            type="button"
            className={`floating-pill-btn${activeTab === 'now' ? ' active' : ''}`}
            aria-current={activeTab === 'now' ? 'page' : undefined}
            onClick={() => handleNavigateTab('now')}
          >
            <Compass size={19} aria-hidden="true" />
            <span>Now</span>
          </button>
          <button
            type="button"
            className={`floating-pill-btn${activeTab === 'backlog' ? ' active' : ''}`}
            aria-current={activeTab === 'backlog' ? 'page' : undefined}
            onClick={() => handleNavigateTab('backlog')}
          >
            <Layers size={19} aria-hidden="true" />
            <span>Backlog</span>
            <span className="pill-nav-count tabular-nums">{openAndSnoozedCount}</span>
          </button>
          <button
            type="button"
            className={`floating-pill-btn${activeTab === 'schedule' ? ' active' : ''}`}
            aria-current={activeTab === 'schedule' ? 'page' : undefined}
            onClick={() => handleNavigateTab('schedule')}
          >
            <CalendarDays size={19} aria-hidden="true" />
            <span>Schedule</span>
          </button>
        </nav>

        <button
          type="button"
          className="floating-add-btn"
          aria-label="Quick Capture"
          title="Quick Capture"
          onClick={() => setCaptureOpen(true)}
        >
          <Plus size={22} aria-hidden="true" />
        </button>
      </div>

      {captureOpen && (
        <QuickCaptureSheet
          courses={scheduleCourses}
          todayDate={todayLocalDate}
          onCreateTask={handleCreateTask}
          onCreateGoal={handleCreateGoal}
          onClose={() => setCaptureOpen(false)}
        />
      )}
      {undoBanner && (
        <UndoSnackbar message={undoBanner.message} busy={undoBusy} onUndo={handleUndo} onDismiss={dismissUndo} />
      )}
      {interruptedFocus && (
        <FocusRecoveryPrompt
          prompt={interruptedFocus}
          busy={focusBusy}
          onLog={() => { void handleLogInterrupted(); }}
          onDiscard={handleDiscardInterrupted}
        />
      )}
      {sleepEditorOpen && sleepAnchorDraft && (
        <SleepAnchorSetup
          mode="edit"
          initial={sleepAnchorDraft}
          onSave={handleSaveSleepAnchors}
          onClose={() => setSleepEditorOpen(false)}
        />
      )}
      {exceptionSheetOpen && activeClassPill && (
        <ClassExceptionSheet
          pill={activeClassPill}
          busy={exceptionBusy}
          onCancelClass={() => { void handleCancelClass(); }}
          onDelayClass={(mins) => { void handleDelayClass(mins); }}
          onClose={() => setExceptionSheetOpen(false)}
        />
      )}
      {deadlineTask && (
        <DeadlinePushedSheet
          key={deadlineTask.id}
          task={deadlineTask}
          nowIso={nowIso}
          timeZone={timeZone}
          busy={deadlineBusy}
          onSave={handlePushDeadline}
          onClose={() => setDeadlineTask(null)}
        />
      )}
      {editingBacklog && (
        <EditBacklogSheet
          key={editingBacklog.kind === 'task' ? `task-${editingBacklog.task.id}` : `goal-${editingBacklog.group.goalId}`}
          target={editingBacklog}
          scheduleCourses={scheduleCourses}
          coursesById={courseById}
          todayDate={todayLocalDate}
          timeZone={timeZone}
          onSaveTask={handleUpdateTask}
          onSaveGoal={handleUpdateGoal}
          onClose={() => setEditingBacklog(null)}
        />
      )}
      {settingsOpen && (
        <SettingsSheet
          theme={theme}
          onChangeTheme={handleChangeTheme}
          sleepSummary={settings ? `${formatTime12h(settings.target_bedtime)} bedtime \u00b7 ${formatTimeRange12h(settings.anchor_wake_earliest, settings.anchor_wake_latest)} wake` : null}
          storageReport={storageReport}
          onEditSleepAnchors={() => setSleepEditorOpen(true)}
          onExportBackup={handleExportBackup}
          onRestoreBackup={handleRestoreBackup}
          onEraseAllData={handleEraseAllData}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}
