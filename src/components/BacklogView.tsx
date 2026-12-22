import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle, CalendarClock, Check, CheckCircle2, ChevronDown, ChevronRight,
  Eye, EyeOff, Lock, MoreHorizontal, Pencil, Play, Plus, RotateCcw, Trash2,
} from 'lucide-react';
import type { Course, Task } from '../db/types';
import { formatTime12h, toLocalParts } from '../engine/time';
import {
  BACKLOG_FILTERS, getBacklogEmptyCopy,
  type BacklogDisplayModel, type BacklogFilter, type BacklogGoalGroupEntry,
} from '../engine/views';
import { BottomSheet } from './BottomSheet';
import { RaquoMascot } from './RaquoMascot';

const FILTER_LABELS: Record<BacklogFilter, string> = { open: 'Open', snoozed: 'Snoozed', done: 'Done' };

function formatDurationCompact(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h === 0 ? `${m}m` : m === 0 ? `${h}h` : `${h}h ${m}m`;
}

type PendingDeleteTarget =
  | { kind: 'task'; task: Task }
  | { kind: 'goal'; group: BacklogGoalGroupEntry };

interface BacklogViewProps {
  model: BacklogDisplayModel;
  activeFilter: BacklogFilter;
  onChangeFilter: (filter: BacklogFilter) => void;
  coursesById: ReadonlyMap<number, Course>;
  timeZone: string;
  guardrailActive: boolean;
  busyTaskId: number | null;
  hideTitles: boolean;
  onToggleHideTitles: () => void;
  onStartTask: (task: Task) => void;
  onCompleteTask: (task: Task) => void;
  onPushDeadline: (task: Task) => void;
  onUnsnooze: (taskId: number) => void;
  onEditTask: (task: Task) => void;
  onEditGoal: (group: BacklogGoalGroupEntry) => void;
  onDeleteTask: (task: Task) => Promise<void>;
  onDeleteGoal: (group: BacklogGoalGroupEntry) => Promise<void>;
  onOpenCapture: () => void;
}

export function BacklogView({
  model, activeFilter, onChangeFilter, coursesById, timeZone,
  guardrailActive, busyTaskId, hideTitles, onToggleHideTitles,
  onStartTask, onCompleteTask, onPushDeadline, onUnsnooze,
  onEditTask, onEditGoal, onDeleteTask, onDeleteGoal, onOpenCapture,
}: BacklogViewProps) {
  const [expandedGoalIds, setExpandedGoalIds] = useState<ReadonlySet<number>>(() => new Set());
  const [openMenuKey, setOpenMenuKey] = useState<string | null>(null);
  const [menuOpenUpward, setMenuOpenUpward] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<PendingDeleteTarget | null>(null);
  const [deleting, setDeleting] = useState(false);
  const openMenuAnchorRef = useRef<HTMLDivElement | null>(null);

  const entries = model[activeFilter];
  const empty = getBacklogEmptyCopy(activeFilter);

  useEffect(() => {
    if (openMenuKey === null) return;
    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node | null;
      if (openMenuAnchorRef.current && target && openMenuAnchorRef.current.contains(target)) {
        return;
      }
      setOpenMenuKey(null);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpenMenuKey(null);
    }
    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenuKey]);

  function toggleGoalExpanded(goalId: number) {
    setExpandedGoalIds((prev) => {
      const next = new Set(prev);
      if (next.has(goalId)) next.delete(goalId);
      else next.add(goalId);
      return next;
    });
  }

  async function confirmPendingDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      if (pendingDelete.kind === 'task') {
        await onDeleteTask(pendingDelete.task);
      } else {
        await onDeleteGoal(pendingDelete.group);
      }
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  }

  function renderMoreMenu(input: {
    menuKey: string;
    label: string;
    disabled?: boolean;
    onEdit: () => void;
    onDelete: () => void;
  }) {
    const isOpen = openMenuKey === input.menuKey;
    return (
      <div
        className="backlog-menu-anchor"
        ref={isOpen ? openMenuAnchorRef : undefined}
      >
        <button
          type="button"
          className={`backlog-more-btn${isOpen ? ' active' : ''}`}
          disabled={input.disabled}
          aria-label={`More actions for ${input.label}`}
          aria-haspopup="menu"
          aria-expanded={isOpen}
          title="Edit or delete"
          onClick={(event) => {
            if (openMenuKey === input.menuKey) {
              setOpenMenuKey(null);
              return;
            }
            const rect = event.currentTarget.getBoundingClientRect();
            setMenuOpenUpward(window.innerHeight - rect.bottom < 195);
            setOpenMenuKey(input.menuKey);
          }}
        >
          <MoreHorizontal size={16} aria-hidden="true" />
        </button>

        {isOpen && (
          <div
            className={`backlog-item-menu${menuOpenUpward ? ' open-upward' : ''}`}
            role="menu"
            aria-label={`Actions for ${input.label}`}
          >
            <button
              type="button"
              role="menuitem"
              className="backlog-menu-option"
              onClick={() => {
                setOpenMenuKey(null);
                input.onEdit();
              }}
            >
              <Pencil size={15} aria-hidden="true" />
              <span>Edit</span>
            </button>
            <button
              type="button"
              role="menuitem"
              className="backlog-menu-option danger"
              onClick={() => {
                setOpenMenuKey(null);
                input.onDelete();
              }}
            >
              <Trash2 size={15} aria-hidden="true" />
              <span>Delete</span>
            </button>
          </div>
        )}
      </div>
    );
  }

  function renderGoalGroup(group: BacklogGoalGroupEntry) {
    const expanded = expandedGoalIds.has(group.goalId);
    const course = group.courseId !== null ? coursesById.get(group.courseId) : undefined;
    const dueParts = group.dueAt ? toLocalParts(group.dueAt, timeZone) : null;
    const dueLabel = dueParts ? `Due ${dueParts.date} ${formatTime12h(dueParts.time)}` : null;
    const doneParts = group.latestCompletedAt ? toLocalParts(group.latestCompletedAt, timeZone) : null;
    const progressPct = group.totalSessions > 0 ? Math.round((group.doneCount / group.totalSessions) * 100) : 0;
    const visibleTitle = hideTitles
      ? `${group.goalType === 'project' ? 'Project goal' : 'Exam goal'} (${group.totalSessions} sessions)`
      : `${course ? `${course.code}: ` : ''}${group.title}`;
    const panelId = `backlog-goal-sessions-${group.goalId}`;

    return (
      <div key={`goal-${group.goalId}`} className={`backlog-goal-group${expanded ? ' expanded' : ''}`}>
        <div className="backlog-goal-header">
          <button
            type="button"
            className="backlog-goal-trigger"
            aria-expanded={expanded}
            aria-controls={panelId}
            onClick={() => toggleGoalExpanded(group.goalId)}
          >
            <div className="min-w-0 flex-1">
              <div className="list-row-title">
                {course && !hideTitles && (
                  <span className="course-dot" style={{ backgroundColor: course.color_hex }} />
                )}
                <span>{visibleTitle}</span>
              </div>
              <p className="meta-sub tabular-nums">
                {group.doneCount}/{group.totalSessions} sessions
                {activeFilter === 'done'
                  ? (doneParts ? ` \u00b7 Done ${doneParts.date} ${formatTime12h(doneParts.time)}` : ' \u00b7 Completed')
                  : ` \u00b7 ${formatDurationCompact(group.remainingMinutes)} left`}
                {activeFilter !== 'done' && dueLabel ? ` \u00b7 ${dueLabel}` : ''}
              </p>
              <div className="goal-progress-track" aria-hidden="true">
                <div className="goal-progress-fill" style={{ width: `${progressPct}%` }} />
              </div>
            </div>
            <span className="backlog-goal-chevron" aria-hidden="true">
              {expanded ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
            </span>
          </button>

          {renderMoreMenu({
            menuKey: `goal-${group.goalId}`,
            label: visibleTitle,
            onEdit: () => onEditGoal(group),
            onDelete: () => setPendingDelete({ kind: 'goal', group }),
          })}
        </div>

        {expanded && (
          <div id={panelId} className="backlog-sessions-panel" role="region" aria-label={`${visibleTitle} sessions`}>
            {group.sessions.map((session) => {
              const isLocked = session.state === 'locked';
              const isDone = session.state === 'done';
              const isAvailable = session.state === 'available';
              const isSnoozed = session.state === 'snoozed';
              const sessionDoneParts = session.task.completed_at
                ? toLocalParts(session.task.completed_at, timeZone)
                : null;
              const sessionWakeLabel = session.task.snoozed_until
                ? `Snoozed until ${formatTime12h(toLocalParts(session.task.snoozed_until, timeZone).time)}`
                : 'Snoozed';

              return (
                <div
                  key={session.task.id}
                  className={`backlog-session-row ${session.state}`}
                  aria-disabled={isLocked ? true : undefined}
                >
                  <span className={`session-step-badge ${session.state}`} aria-hidden="true">
                    {isDone ? (
                      <CheckCircle2 size={15} />
                    ) : isLocked ? (
                      <Lock size={13} />
                    ) : (
                      session.sessionNumber
                    )}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="backlog-session-title">
                      Session {session.sessionNumber} of {session.totalSessions}
                    </div>
                    <p className="meta-sub tabular-nums">
                      {isDone && (
                        <>
                          Done{sessionDoneParts ? ` ${sessionDoneParts.date} ${formatTime12h(sessionDoneParts.time)}` : ''}
                          {' \u00b7 '}
                          {session.task.actual_minutes > 0 ? `${session.task.actual_minutes}m focused` : `${session.task.est_minutes}m`}
                        </>
                      )}
                      {isAvailable && (
                        <>
                          {session.task.remaining_minutes}m
                          {session.task.target_date ? ` \u00b7 Target ${session.task.target_date}` : ''}
                        </>
                      )}
                      {isSnoozed && (
                        <>
                          {sessionWakeLabel} &middot; {session.task.remaining_minutes}m
                        </>
                      )}
                      {isLocked && (
                        <>
                          {session.task.remaining_minutes}m &middot; Finish Session {session.lockedBySessionNumber ?? (session.sessionNumber - 1)} first
                        </>
                      )}
                    </p>
                  </div>

                  <div className="backlog-session-action">
                    {isAvailable && (
                      <button
                        type="button"
                        className="btn-primary btn-compact"
                        disabled={busyTaskId === session.task.id}
                        aria-label={`Start Session ${session.sessionNumber} of ${session.totalSessions}`}
                        onClick={() => onStartTask(session.task)}
                      >
                        <Play size={14} aria-hidden="true" />
                        <span>Start</span>
                      </button>
                    )}
                    {isSnoozed && (
                      <button
                        type="button"
                        className="btn-ghost btn-compact"
                        disabled={busyTaskId === session.task.id}
                        onClick={() => onUnsnooze(session.task.id)}
                      >
                        <RotateCcw size={14} aria-hidden="true" />
                        <span>Unsnooze</span>
                      </button>
                    )}
                    {isLocked && (
                      <span className="session-locked-tag">
                        <Lock size={13} aria-hidden="true" />
                        <span>Locked</span>
                      </span>
                    )}
                    {isDone && (
                      <span className="session-done-tag">
                        <Check size={13} aria-hidden="true" />
                        <span>Done</span>
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <section className="surface-card" aria-label="Task Backlog">
      <div className="header-row">
        <div>
          <h1 className="tabular-nums">Backlog ({model.total})</h1>
          <p className="meta-sub">Full list view—kept tucked away from Now so you only triage 1–3 moves at a time.</p>
        </div>
        <button
          type="button"
          className="btn-ghost btn-compact"
          aria-pressed={hideTitles}
          onClick={onToggleHideTitles}
        >
          {hideTitles ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
          <span>{hideTitles ? 'Titles hidden' : 'Hide titles'}</span>
        </button>
      </div>

      <div className="segmented backlog-filter-tabs" role="tablist" aria-label="Backlog filter tabs">
        {BACKLOG_FILTERS.map((filter) => (
          <button
            key={filter}
            type="button"
            role="tab"
            aria-selected={activeFilter === filter}
            className={activeFilter === filter ? 'seg-btn active tabular-nums' : 'seg-btn tabular-nums'}
            onClick={() => onChangeFilter(filter)}
          >
            {FILTER_LABELS[filter]} ({model.counts[filter]})
          </button>
        ))}
      </div>

      {activeFilter === 'open' && guardrailActive && entries.length > 0 && (
        <p className="notice" style={{ marginTop: '0.85rem' }}>
          Guardrail active — high-focus study is paused on Now, and you remain free to start any available task here.
        </p>
      )}

      <div role="tabpanel" aria-label={`${FILTER_LABELS[activeFilter]} tasks`}>
        {entries.length === 0 ? (
          <div className="empty-state-box">
            <div className="flex items-center gap-3">
              <RaquoMascot mood={activeFilter === 'done' ? 'celebrating' : 'curious'} size="sm" />
              <div>
                <h2 style={{ marginBottom: '0.15rem' }}>{empty.heading}</h2>
                <p className="meta-sub">{empty.message}</p>
              </div>
            </div>
            <div className="row-actions">
              <button type="button" className="btn-primary btn-compact" onClick={onOpenCapture}>
                <Plus size={16} aria-hidden="true" />
                <span>{empty.ctaLabel.replace(/^\+\s*/, '')}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="list-stack">
            {entries.map((entry) => {
              if (entry.kind === 'goal') return renderGoalGroup(entry);

              const { task } = entry;
              const course = task.course_id !== null ? coursesById.get(task.course_id) : undefined;
              const paused = activeFilter === 'open' && guardrailActive && task.domain === 'study' && task.energy_level === 'high';
              const dueParts = task.due_at ? toLocalParts(task.due_at, timeZone) : null;
              const dueLabel = dueParts ? `Due ${dueParts.date} ${formatTime12h(dueParts.time)}` : null;
              const wakeLabel = task.snoozed_until ? `Snoozed until ${formatTime12h(toLocalParts(task.snoozed_until, timeZone).time)}` : 'Snoozed';
              const doneParts = task.completed_at ? toLocalParts(task.completed_at, timeZone) : null;
              const visibleTitle = hideTitles
                ? `${task.domain === 'errand' ? 'Errand' : 'Study block'} (${task.remaining_minutes}m)`
                : `${course ? `${course.code}: ` : ''}${task.title}`;

              return (
                <div key={task.id} className="list-row">
                  <div className="list-row-main">
                    <div className="backlog-title-row">
                      <div className="list-row-title">
                        {course && !hideTitles && (
                          <span className="course-dot" style={{ backgroundColor: course.color_hex }} />
                        )}
                        <span>{visibleTitle}</span>
                      </div>
                      {renderMoreMenu({
                        menuKey: `task-${task.id}`,
                        label: visibleTitle,
                        disabled: busyTaskId === task.id,
                        onEdit: () => onEditTask(task),
                        onDelete: () => setPendingDelete({ kind: 'task', task }),
                      })}
                    </div>
                    {activeFilter === 'open' && (
                      <p className="meta-sub tabular-nums">
                        {task.remaining_minutes}m &middot; {task.energy_level} energy &middot; {task.context_tag}
                        {dueLabel ? ` \u00b7 ${dueLabel}` : ''}{paused ? ' \u00b7 paused by guardrail' : ''}
                      </p>
                    )}
                    {activeFilter === 'snoozed' && (
                      <p className="meta-sub tabular-nums">{wakeLabel} &middot; {task.remaining_minutes}m &middot; {task.context_tag}</p>
                    )}
                    {activeFilter === 'done' && (
                      <p className="meta-sub tabular-nums">
                        {doneParts ? `Done ${doneParts.date} ${formatTime12h(doneParts.time)}` : 'Done'}
                        {' \u00b7 '}
                        {task.actual_minutes > 0 ? `${task.actual_minutes}m focused` : `${task.est_minutes}m est`}
                      </p>
                    )}
                  </div>

                  {activeFilter === 'open' && (
                    <div className="row-actions">
                      <button
                        type="button"
                        className="btn-primary btn-compact"
                        disabled={busyTaskId === task.id}
                        onClick={() => onStartTask(task)}
                      >
                        <Play size={15} aria-hidden="true" />
                        <span>Start</span>
                      </button>
                      <button
                        type="button"
                        className="btn-ghost btn-compact"
                        disabled={busyTaskId === task.id}
                        onClick={() => onCompleteTask(task)}
                      >
                        <Check size={15} aria-hidden="true" />
                        <span>Done</span>
                      </button>
                      <button
                        type="button"
                        className="btn-ghost btn-compact"
                        disabled={busyTaskId === task.id}
                        onClick={() => onPushDeadline(task)}
                      >
                        <CalendarClock size={15} aria-hidden="true" />
                        <span>Push</span>
                      </button>
                    </div>
                  )}

                  {activeFilter === 'snoozed' && (
                    <div className="row-actions">
                      <button
                        type="button"
                        className="btn-ghost btn-compact"
                        disabled={busyTaskId === task.id}
                        onClick={() => onUnsnooze(task.id)}
                      >
                        <RotateCcw size={15} aria-hidden="true" />
                        <span>Unsnooze</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {pendingDelete && (
        <BottomSheet
          role="alertdialog"
          ariaLabel={pendingDelete.kind === 'goal' ? 'Confirm delete goal' : 'Confirm delete task'}
          panelClassName="confirm-sheet"
          dismissible={!deleting}
          onClose={() => setPendingDelete(null)}
        >
          <div className="confirm-header">
            <AlertTriangle size={22} className="confirm-icon-amber" aria-hidden="true" />
            <h2>{pendingDelete.kind === 'goal' ? 'Delete goal & sessions?' : 'Delete task?'}</h2>
          </div>
          <p className="meta-sub">
            {pendingDelete.kind === 'goal'
              ? `Remove "${pendingDelete.group.title}" and all ${pendingDelete.group.totalSessions} split sessions from your backlog? This cannot be undone.`
              : `Remove "${pendingDelete.task.title}" from your backlog? This cannot be undone.`}
          </p>
          <div className="row-actions">
            <button
              type="button"
              className="btn-caution"
              disabled={deleting}
              style={{ flex: 1 }}
              onClick={() => { void confirmPendingDelete(); }}
            >
              <Trash2 size={16} aria-hidden="true" />
              <span>{deleting ? 'Deleting...' : pendingDelete.kind === 'goal' ? 'Delete goal' : 'Delete task'}</span>
            </button>
            <button
              type="button"
              className="btn-ghost"
              disabled={deleting}
              onClick={() => setPendingDelete(null)}
            >
              Keep it
            </button>
          </div>
        </BottomSheet>
      )}
    </section>
  );
}
