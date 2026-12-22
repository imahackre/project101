import { useEffect, useState } from 'react';
import { Check, Clock3, Compass, Pause, Play, Timer } from 'lucide-react';
import type { Course, Task } from '../db/types';
import {
  computeElapsedFocusMs, formatFocusCountdown, type ActiveFocusSession,
} from '../engine/focusTimer';
import { selectFocusMascotState } from '../engine/mascot';
import { nowUtcIso, type UtcIso } from '../engine/time';
import { RaquoMascot } from './RaquoMascot';

const DEFAULT_TINY_STEP = 'Open your workspace and spend 2 minutes on the first step.';
const RING_RADIUS = 116;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

interface FocusTimerProps {
  session: ActiveFocusSession;
  task: Task;
  course?: Course;
  busy: boolean;
  hideTitles: boolean;
  onTogglePause: (nowIso: UtcIso) => void;
  onMarkDone: () => void;
  onLogPartial: () => void;
  onSnooze: () => void;
}

export function FocusTimer({
  session, task, course, busy, hideTitles, onTogglePause, onMarkDone, onLogPartial, onSnooze,
}: FocusTimerProps) {
  const [tickNow, setTickNow] = useState<UtcIso>(() => nowUtcIso());

  useEffect(() => {
    if (session.pausedAt !== null) return;
    const syncNow = () => setTickNow(nowUtcIso());
    const interval = window.setInterval(syncNow, 1000);
    document.addEventListener('visibilitychange', syncNow);
    window.addEventListener('focus', syncNow);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', syncNow);
      window.removeEventListener('focus', syncNow);
    };
  }, [session.pausedAt]);

  function handlePauseResume() {
    const actionNow = nowUtcIso();
    setTickNow(actionNow);
    onTogglePause(actionNow);
  }

  const plannedMs = Math.max(60_000, session.plannedMinutes * 60_000);
  const elapsedMs = computeElapsedFocusMs(session, tickNow);
  const elapsedMinutes = Math.floor(elapsedMs / 60_000);
  const remainingMs = Math.max(0, plannedMs - elapsedMs);
  const progressRatio = Math.min(1, Math.max(0, elapsedMs / plannedMs));
  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - progressRatio);
  const isPaused = session.pausedAt !== null;
  const isBlockComplete = remainingMs === 0;
  const mascot = selectFocusMascotState(isPaused, isBlockComplete);

  const statusPill = isPaused ? 'Paused' : isBlockComplete ? 'Block reached' : `${session.plannedMinutes}m block`;
  const statusText = isPaused
    ? `Paused \u00b7 ${elapsedMinutes}m focused of ${session.plannedMinutes}m`
    : isBlockComplete
      ? `Planned ${session.plannedMinutes}m reached \u00b7 ${elapsedMinutes}m focused`
      : `${elapsedMinutes}m focused \u00b7 ${session.plannedMinutes}m planned`;

  const displayTitle = hideTitles
    ? `${task.domain === 'errand' ? 'Errand' : 'Study block'} (${session.plannedMinutes}m)`
    : task.title;
  const displayStep = hideTitles
    ? 'Classroom privacy is on. Stay with your current step.'
    : (task.first_tiny_step?.trim() || DEFAULT_TINY_STEP);

  return (
    <main className="focus-screen" aria-label="Focus Timer">
      <header className="header-row">
        <div className="card-kicker" style={{ marginBottom: 0 }}>
          <span className="kicker-rank">Focus Timer</span>
          <span aria-hidden="true">&middot;</span>
          {course && !hideTitles && <span className="course-dot" style={{ backgroundColor: course.color_hex }} />}
          <span>{course && !hideTitles ? course.code : task.domain === 'errand' ? 'Life / Errand' : 'Study'}</span>
        </div>
        <span className="deck-counter tabular-nums">{statusPill}</span>
      </header>

      <section className="focus-body">
        <h1 className="focus-title">{displayTitle}</h1>

        <div className="focus-ring-stage">
          <svg width="260" height="260" viewBox="0 0 260 260" className="focus-ring-svg" aria-hidden="true">
            <circle cx="130" cy="130" r={RING_RADIUS} className="focus-ring-track" />
            <circle
              cx="130"
              cy="130"
              r={RING_RADIUS}
              className={isPaused ? 'focus-ring-progress paused' : 'focus-ring-progress'}
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={strokeDashoffset}
            />
          </svg>
          <div className="focus-ring-center">
            <RaquoMascot mood={mascot.mood} size="sm" />
            <div className={isPaused ? 'focus-clock paused' : 'focus-clock'} role="timer" aria-label="Remaining focus time">
              {formatFocusCountdown(remainingMs)}
            </div>
            <p className="focus-sub tabular-nums" aria-live="polite">{statusText}</p>
          </div>
        </div>

        <p className="meta-sub" style={{ maxWidth: '28rem' }}>{mascot.body}</p>

        <div className="tiny-step-box focus-step-wrap">
          <span className="tiny-step-header">
            <Compass size={15} aria-hidden="true" />
            <span>First 2-Minute Action</span>
          </span>
          <p>{displayStep}</p>
        </div>
      </section>

      <div className="focus-controls" role="group" aria-label="Focus timer controls">
        <button type="button" className="btn-primary focus-span action-start" disabled={busy} onClick={onMarkDone}>
          <Check size={19} aria-hidden="true" />
          <span>Mark Done</span>
        </button>
        <button type="button" className="btn-ghost" disabled={busy} onClick={handlePauseResume}>
          {isPaused ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}
          <span>{isPaused ? 'Resume' : 'Pause'}</span>
        </button>
        <button type="button" className="btn-ghost" disabled={busy} onClick={onLogPartial}>
          <Timer size={16} aria-hidden="true" />
          <span>Log Partial Progress</span>
        </button>
        <button type="button" className="btn-ghost focus-span" disabled={busy} onClick={onSnooze}>
          <Clock3 size={16} aria-hidden="true" />
          <span>Snooze 2h</span>
        </button>
      </div>
    </main>
  );
}
