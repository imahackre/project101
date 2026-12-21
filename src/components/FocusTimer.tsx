import { useEffect, useState } from 'react';
import type { Course, Task } from '../db/types';
import {
  computeElapsedFocusMs, formatFocusCountdown, type ActiveFocusSession,
} from '../engine/focusTimer';
import { nowUtcIso, type UtcIso } from '../engine/time';

const DEFAULT_TINY_STEP = 'Open your workspace and spend 2 minutes on the first step.';

interface FocusTimerProps {
  session: ActiveFocusSession;
  task: Task;
  course?: Course;
  busy: boolean;
  onTogglePause: (nowIso: UtcIso) => void;
  onMarkDone: () => void;
  onLogPartial: () => void;
  onSnooze: () => void;
}

export function FocusTimer({
  session, task, course, busy, onTogglePause, onMarkDone, onLogPartial, onSnooze,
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

  const elapsedMs = computeElapsedFocusMs(session, tickNow);
  const elapsedMinutes = Math.floor(elapsedMs / 60_000);
  const remainingMs = Math.max(0, session.plannedMinutes * 60_000 - elapsedMs);
  const isPaused = session.pausedAt !== null;
  const isBlockComplete = remainingMs === 0;
  const statusPill = isPaused ? 'Paused' : isBlockComplete ? 'Block reached' : `${session.plannedMinutes}m block`;
  const statusText = isPaused
    ? `Paused \u00b7 ${elapsedMinutes}m focused of ${session.plannedMinutes}m`
    : isBlockComplete
      ? `Planned ${session.plannedMinutes}m reached \u00b7 ${elapsedMinutes}m focused`
      : `${elapsedMinutes}m focused \u00b7 ${session.plannedMinutes}m planned`;

  return (
    <main className="focus-screen" aria-label="Focus Timer">
      <header className="header-row app-topbar">
        <div className="now-card-tags focus-tags">
          <span className="badge">Focus Timer</span>
          <span className="domain-pill">
            {course && <span className="course-dot" style={{ backgroundColor: course.color_hex }} />}
            {course ? course.code : task.domain === 'errand' ? 'Errand' : 'Study'}
          </span>
        </div>
        <span className="rank-pill">{statusPill}</span>
      </header>
      <section className="focus-body">
        <h1 className="focus-title">{task.title}</h1>
        <div className="focus-clock-card">
          <div className={isPaused ? 'focus-clock paused' : 'focus-clock'} role="timer" aria-label="Remaining focus time">
            {formatFocusCountdown(remainingMs)}
          </div>
          <p className="focus-sub" aria-live="polite">{statusText}</p>
        </div>
        <div className="tiny-step-box">
          <span className="checkin-label">First 2-Minute Action</span>
          <p>{task.first_tiny_step?.trim() || DEFAULT_TINY_STEP}</p>
        </div>
      </section>
      <div className="focus-controls" role="group" aria-label="Focus timer controls">
        <button type="button" className="btn-primary focus-span" disabled={busy} onClick={onMarkDone}>
          Mark Done
        </button>
        <button type="button" className="btn-ghost" disabled={busy} onClick={handlePauseResume}>
          {isPaused ? 'Resume' : 'Pause'}
        </button>
        <button type="button" className="btn-ghost" disabled={busy} onClick={onLogPartial}>
          Log Partial Progress
        </button>
        <button type="button" className="btn-ghost focus-span" disabled={busy} onClick={onSnooze}>
          Snooze 2h
        </button>
      </div>
    </main>
  );
}
