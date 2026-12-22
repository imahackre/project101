import { useEffect, useRef, useState } from 'react';
import type { Course, Goal, Task } from '../db/types';
import { formatGoalContrastLabel } from '../engine/goalChunker';
import type { GuardrailCard } from '../engine/guardrails';
import type { MovementCard } from '../engine/movement';
import { toLocalParts } from '../engine/time';
import type { NowCard } from '../engine/triage';
import type { BacklogFilter } from '../engine/views';

interface NowDeckProps {
  guardrailCard: GuardrailCard | null;
  guardrailBusy: boolean;
  movementCard: MovementCard | null;
  movementBusy: boolean;
  cards: readonly NowCard[];
  coursesById: ReadonlyMap<number, Course>;
  goalsById: ReadonlyMap<number, Goal>;
  nowIso: string;
  timeZone: string;
  isUsableGap: boolean;
  openTaskCount: number;
  snoozedCount: number;
  busyTaskId: number | null;
  onOpenCapture: () => void;
  onStart: (card: NowCard) => void;
  onDone: (card: NowCard) => void;
  onNotNow: (card: NowCard) => void;
  onPushDeadline: (task: Task) => void;
  onLogBreak: (minutes: number) => void;
  onWindDown: () => void;
  onCompleteMovement: (card: MovementCard) => void;
  onDismissMovement: (card: MovementCard) => void;
  onOpenBacklog: (filter?: BacklogFilter) => void;
}

const DEFAULT_TINY_STEP = 'Open your workspace and spend 2 minutes on the first step.';

function formatCalmDue(dueAt: string | null, nowIso: string, timeZone: string): string | null {
  if (dueAt === null) return null;
  const dueLocal = toLocalParts(dueAt, timeZone);
  const nowLocal = toLocalParts(nowIso, timeZone);
  return dueLocal.date === nowLocal.date ? `Due today ${dueLocal.time}` : `Due ${dueLocal.date} ${dueLocal.time}`;
}

function formatDurationMeta(card: NowCard, goal?: Goal): string {
  if (goal) {
    const contrast = formatGoalContrastLabel(card.suggestedMinutes, goal.total_est_minutes);
    return card.isStarterSprint
      ? `Start with ${contrast} \u00b7 ${card.calibratedRemainingMinutes}m calibrated`
      : contrast;
  }
  if (card.isStarterSprint) {
    return `Start with ${card.suggestedMinutes}m \u00b7 ${card.calibratedRemainingMinutes}m calibrated total`;
  }
  if (card.calibratedRemainingMinutes !== card.task.remaining_minutes) {
    return `${card.calibratedRemainingMinutes}m calibrated (from ${card.task.remaining_minutes}m)`;
  }
  return `${card.calibratedRemainingMinutes}m`;
}

export function NowDeck({
  guardrailCard, guardrailBusy, movementCard, movementBusy, cards, coursesById, goalsById, nowIso, timeZone, isUsableGap,
  openTaskCount, snoozedCount, busyTaskId, onOpenCapture, onStart, onDone, onNotNow,
  onPushDeadline, onLogBreak, onWindDown, onCompleteMovement, onDismissMovement, onOpenBacklog,
}: NowDeckProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const deckItemKeys = [
    ...(guardrailCard ? [`guardrail-${guardrailCard.kind}`] : []),
    ...(movementCard ? [`movement-${movementCard.kind}`] : []),
    ...cards.map((c) => `task-${c.task.id}`),
  ];
  const leadingSpecialCount = (guardrailCard ? 1 : 0) + (movementCard ? 1 : 0);
  const deckKey = deckItemKeys.join(',');
  const totalCards = deckItemKeys.length;
  const [scrollState, setScrollState] = useState<{ key: string; index: number }>({ key: deckKey, index: 0 });
  const activeIndex = scrollState.key === deckKey ? Math.min(scrollState.index, Math.max(0, totalCards - 1)) : 0;

  useEffect(() => {
    trackRef.current?.scrollTo({ left: 0, behavior: 'auto' });
  }, [deckKey]);

  function handleScroll() {
    const track = trackRef.current;
    if (!track || totalCards <= 1) return;
    const firstCard = track.firstElementChild as HTMLElement | null;
    const stride = firstCard ? firstCard.offsetWidth + 12 : track.clientWidth;
    const next = Math.max(0, Math.min(totalCards - 1, Math.round(track.scrollLeft / Math.max(1, stride))));
    setScrollState({ key: deckKey, index: next });
  }

  function scrollToCard(index: number) {
    const track = trackRef.current;
    const target = track?.children.item(index) as HTMLElement | null;
    if (track && target) track.scrollTo({ left: target.offsetLeft, behavior: 'smooth' });
    setScrollState({ key: deckKey, index });
  }

  if (totalCards === 0) {
    if (openTaskCount === 0 && snoozedCount === 0) {
      return (
        <section className="status-card now-empty-card" aria-label="Now recommendations">
          <span className="badge">Now</span>
          <h2>Add one thing on your mind</h2>
          <p>Capture one study task or errand and Raquo will suggest your next realistic move for this window.</p>
          <div className="row-actions">
            <button className="btn-primary" type="button" onClick={onOpenCapture}>
              + Add a task
            </button>
          </div>
        </section>
      );
    }
    return (
      <section className="status-card now-empty-card" aria-label="Now recommendations">
        <span className="badge">Now</span>
        <h2>Nothing fits this gap right now</h2>
        <p>
          {isUsableGap
            ? 'No open tasks match your current energy and context. Capture a quick move or switch filters above.'
            : 'Under 10m available. Capture a quick <= 10m step or adjust your gap above.'}
        </p>
        <div className="row-actions">
          <button className="btn-primary" type="button" onClick={onOpenCapture}>
            + Add a quick task
          </button>
          {snoozedCount > 0 && (
            <button className="btn-ghost" type="button" onClick={() => onOpenBacklog('snoozed')}>
              View snoozed in Backlog ({snoozedCount})
            </button>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="now-deck-section" aria-label="Now recommendations">
      <div className="deck-header">
        <span className="checkin-label">Now &middot; pick one move</span>
        <span className="deck-counter" aria-live="polite">
          {activeIndex + 1} of {totalCards}
        </span>
      </div>
      {!isUsableGap && <p className="notice">Under 10m available - showing quick &lt;= 10m items only.</p>}
      <div ref={trackRef} className="now-track" onScroll={handleScroll} role="region" aria-label="Swipeable task cards">
        {guardrailCard && (
          <article
            key={`guardrail-${guardrailCard.kind}`}
            className={totalCards === 1 ? 'now-card guardrail-card single' : 'now-card guardrail-card'}
            aria-label={guardrailCard.title}
          >
            <div>
              <div className="now-card-tags">
                <span className="rank-pill">#1</span>
                <span className="guardrail-badge">{guardrailCard.badge}</span>
              </div>
              <h2 className="now-card-title">{guardrailCard.title}</h2>
              <p className="now-card-meta">{guardrailCard.subtitle}</p>
            </div>
            <div className="tiny-step-box">
              <span className="checkin-label">Next calm move</span>
              <p>{guardrailCard.firstTinyStep}</p>
            </div>
            <div className="card-actions" role="group" aria-label="Guardrail actions">
              {guardrailCard.kind === 'recovery_break' ? (
                <button
                  type="button"
                  className="btn-primary action-start"
                  disabled={guardrailBusy}
                  onClick={() => onLogBreak(guardrailCard.suggestedMinutes)}
                >
                  Log {guardrailCard.suggestedMinutes}m break
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-primary action-start"
                  disabled={guardrailBusy}
                  onClick={onWindDown}
                >
                  Start wind-down
                </button>
              )}
              {(openTaskCount > 0 || snoozedCount > 0) && (
                <button type="button" className="btn-ghost action-full" onClick={() => onOpenBacklog('open')}>
                  Open Backlog
                </button>
              )}
            </div>
          </article>
        )}
        {movementCard && (
          <article
            key={`movement-${movementCard.kind}`}
            className={totalCards === 1 ? 'now-card movement-card single' : 'now-card movement-card'}
            aria-label={movementCard.title}
          >
            <div>
              <div className="now-card-tags">
                <span className="rank-pill">#{guardrailCard ? 2 : 1}</span>
                <span className="movement-badge">{movementCard.badge}</span>
                <span className="domain-pill">Optional &middot; {movementCard.suggestedMinutes}m</span>
              </div>
              <h2 className="now-card-title">{movementCard.title}</h2>
              <p className="now-card-meta">{movementCard.subtitle}</p>
            </div>
            <div className="tiny-step-box">
              <span className="checkin-label">First 2-Minute Action</span>
              <p>{movementCard.firstTinyStep}</p>
            </div>
            <div className="card-actions" role="group" aria-label="Movement reset actions">
              <button
                type="button"
                className="btn-primary action-start"
                disabled={movementBusy}
                onClick={() => onCompleteMovement(movementCard)}
              >
                {movementCard.kind === 'campus_walk'
                  ? `Complete ${movementCard.suggestedMinutes}m walk`
                  : `Complete ${movementCard.suggestedMinutes}m workout`}
              </button>
              <button
                type="button"
                className="btn-ghost action-full"
                disabled={movementBusy}
                onClick={() => onDismissMovement(movementCard)}
              >
                Not today
              </button>
            </div>
          </article>
        )}
        {cards.map((card, idx) => {
          const course = card.task.course_id !== null ? coursesById.get(card.task.course_id) : undefined;
          const goal = card.task.parent_goal_id !== null ? goalsById.get(card.task.parent_goal_id) : undefined;
          const dueLabel = formatCalmDue(card.task.due_at, nowIso, timeZone);
          return (
            <article key={card.task.id} className={totalCards === 1 ? 'now-card single' : 'now-card'}>
              <div>
                <div className="now-card-tags">
                  <span className="rank-pill">#{idx + 1 + leadingSpecialCount}</span>
                  <span className="domain-pill">
                    {course && <span className="course-dot" style={{ backgroundColor: course.color_hex }} />}
                    {course ? course.code : card.task.domain === 'errand' ? 'Errand' : 'Study'}
                  </span>
                  {goal && card.task.session_index !== null && (
                    <span className="sprint-badge">Session {card.task.session_index} of {goal.total_sessions}</span>
                  )}
                  {card.isStarterSprint && card.starterSprintLabel && (
                    <span className="sprint-badge">{card.starterSprintLabel}</span>
                  )}
                </div>
                <h2 className="now-card-title">{card.task.title}</h2>
                <p className="now-card-meta">{formatDurationMeta(card, goal)}</p>
                <p className="block-meta">
                  {card.task.energy_level} energy &middot; {card.task.context_tag}
                  {dueLabel ? ` \u00b7 ${dueLabel}` : ''}
                </p>
              </div>
              <div className="tiny-step-box">
                <span className="checkin-label">First 2-Minute Action</span>
                <p>{card.task.first_tiny_step ?? DEFAULT_TINY_STEP}</p>
              </div>
              <div className="card-actions" role="group" aria-label="Card actions">
                <button
                  type="button"
                  className="btn-primary action-start"
                  disabled={busyTaskId === card.task.id}
                  onClick={() => onStart(card)}
                >
                  Start
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  disabled={busyTaskId === card.task.id}
                  onClick={() => onDone(card)}
                >
                  Done
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  disabled={busyTaskId === card.task.id}
                  onClick={() => onNotNow(card)}
                >
                  Not Now
                </button>
                <button
                  type="button"
                  className="btn-ghost action-full"
                  disabled={busyTaskId === card.task.id}
                  onClick={() => onPushDeadline(card.task)}
                >
                  Deadline Pushed
                </button>
              </div>
            </article>
          );
        })}
      </div>
      <div className="deck-pagination" role="group" aria-label="Now card pagination">
        {deckItemKeys.map((itemKey, idx) => (
          <button
            key={itemKey}
            type="button"
            className="deck-dot-btn"
            aria-label={`Show card ${idx + 1} of ${totalCards}`}
            aria-pressed={idx === activeIndex}
            onClick={() => scrollToCard(idx)}
          >
            <span className={idx === activeIndex ? 'deck-dot active' : 'deck-dot'} />
          </button>
        ))}
        <span className="deck-counter">{activeIndex + 1} of {totalCards}</span>
      </div>
    </section>
  );
}
