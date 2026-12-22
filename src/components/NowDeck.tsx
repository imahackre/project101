import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import {
  CalendarClock, Check, ChevronLeft, ChevronRight, Clock3, Compass, Footprints, Moon, Play, Plus, Sparkles,
} from 'lucide-react';
import type { Course, Goal, Task } from '../db/types';
import {
  getNextLoopIndex,
  getOrderedStackIndices,
  getPrevLoopIndex,
  resolveStepForSwipe,
  resolveSwipeOutcome,
  type SwipeDirection,
} from '../engine/cardStack';
import { formatGoalContrastLabel } from '../engine/goalChunker';
import type { GuardrailCard } from '../engine/guardrails';
import type { MovementCard } from '../engine/movement';
import { formatTime12h, toLocalParts } from '../engine/time';
import type { NowCard } from '../engine/triage';
import type { BacklogFilter } from '../engine/views';
import { RaquoMascot } from './RaquoMascot';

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
  hideTitles: boolean;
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

type DeckItem =
  | { key: string; kind: 'guardrail'; card: GuardrailCard; rank: number }
  | { key: string; kind: 'movement'; card: MovementCard; rank: number }
  | { key: string; kind: 'task'; card: NowCard; rank: number };

const DEFAULT_TINY_STEP = 'Open your workspace and spend 2 minutes on the first step.';
const FLY_OUT_MS = 165;

function formatCalmDue(dueAt: string | null, nowIso: string, timeZone: string): string | null {
  if (dueAt === null) return null;
  const dueLocal = toLocalParts(dueAt, timeZone);
  const nowLocal = toLocalParts(nowIso, timeZone);
  const dueTime = formatTime12h(dueLocal.time);
  return dueLocal.date === nowLocal.date ? `Due today ${dueTime}` : `Due ${dueLocal.date} ${dueTime}`;
}

function formatEnergyLabel(level: Task['energy_level']): string {
  if (level === 'low') return 'Low energy';
  if (level === 'high') return 'High focus';
  return 'Medium energy';
}

function formatContextLabel(tag: Task['context_tag']): string {
  if (tag === 'any') return 'Any device';
  if (tag === 'phone') return 'Phone only';
  if (tag === 'laptop') return 'Laptop';
  if (tag === 'campus') return 'Campus';
  return 'Home';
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
  openTaskCount, snoozedCount, busyTaskId, hideTitles, onOpenCapture, onStart, onDone, onNotNow,
  onPushDeadline, onLogBreak, onWindDown, onCompleteMovement, onDismissMovement, onOpenBacklog,
}: NowDeckProps) {
  const deckItems = useMemo<DeckItem[]>(() => {
    const items: DeckItem[] = [];
    let rank = 1;
    if (guardrailCard) {
      items.push({ key: `guardrail-${guardrailCard.kind}`, kind: 'guardrail', card: guardrailCard, rank });
      rank += 1;
    }
    if (movementCard) {
      items.push({ key: `movement-${movementCard.kind}`, kind: 'movement', card: movementCard, rank });
      rank += 1;
    }
    for (const card of cards) {
      items.push({ key: `task-${card.task.id}`, kind: 'task', card, rank });
      rank += 1;
    }
    return items;
  }, [guardrailCard, movementCard, cards]);

  const deckKey = deckItems.map((item) => item.key).join(',');
  const totalCards = deckItems.length;

  const [indexState, setIndexState] = useState<{ key: string; index: number }>({ key: deckKey, index: 0 });
  const activeIndex = indexState.key === deckKey && totalCards > 0
    ? ((indexState.index % totalCards) + totalCards) % totalCards
    : 0;

  const [previewDir, setPreviewDir] = useState<'next' | 'prev'>('next');
  const [isDragging, setIsDragging] = useState(false);
  const [flyingDir, setFlyingDir] = useState<SwipeDirection | null>(null);

  const cardRefs = useRef<Map<string, HTMLElement>>(new Map());
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startTime: number;
    lastX: number;
    lastTime: number;
    currentDx: number;
    currentDy: number;
    lockedAxis: 'x' | 'y' | null;
    preview: 'next' | 'prev';
  } | null>(null);
  const flyTimerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (flyTimerRef.current !== null) window.clearTimeout(flyTimerRef.current);
  }, []);

  const previewDirection = flyingDir === 'right' ? 'prev' : flyingDir === 'left' ? 'next' : previewDir;
  const orderedIndices = getOrderedStackIndices(activeIndex, totalCards, previewDirection);

  const applyLiveStackStyles = useCallback((dx: number, dy: number, preview: 'next' | 'prev') => {
    const indices = getOrderedStackIndices(activeIndex, totalCards, preview);
    const progress = Math.min(1, Math.abs(dx) / 140);
    indices.forEach((itemIdx, depth) => {
      const item = deckItems[itemIdx];
      if (!item) return;
      const el = cardRefs.current.get(item.key);
      if (!el) return;
      if (depth === 0) {
        const rot = Math.max(-14, Math.min(14, dx * 0.045));
        el.style.transform = `translate3d(${dx}px, ${dy}px, 0) rotate(${rot}deg)`;
      } else if (depth === 1) {
        const scale = 0.95 + progress * 0.05;
        const y = 13 - progress * 13;
        el.style.transform = `translate3d(0, ${y}px, 0) scale(${scale})`;
        el.style.opacity = String(0.84 + progress * 0.16);
      } else {
        const scale = 0.9 + progress * 0.05;
        const y = 25 - progress * 12;
        el.style.transform = `translate3d(0, ${y}px, 0) scale(${scale})`;
        el.style.opacity = String(0.52 + progress * 0.32);
      }
    });
  }, [activeIndex, deckItems, totalCards]);

  const clearLiveStackStyles = useCallback(() => {
    for (const el of cardRefs.current.values()) {
      el.style.transform = '';
      el.style.opacity = '';
    }
  }, []);

  const commitLoopAdvance = useCallback((direction: SwipeDirection, step: 'next' | 'prev' = 'next') => {
    if (totalCards <= 1 || flyingDir !== null) return;
    if (flyTimerRef.current !== null) window.clearTimeout(flyTimerRef.current);
    setIsDragging(false);
    setPreviewDir(step);
    setFlyingDir(direction);
    flyTimerRef.current = window.setTimeout(() => {
      flyTimerRef.current = null;
      clearLiveStackStyles();
      setFlyingDir(null);
      setPreviewDir('next');
      setIndexState((prev) => {
        const base = prev.key === deckKey ? prev.index : 0;
        const next = step === 'next' ? getNextLoopIndex(base, totalCards) : getPrevLoopIndex(base, totalCards);
        return { key: deckKey, index: next };
      });
    }, FLY_OUT_MS);
  }, [clearLiveStackStyles, deckKey, flyingDir, totalCards]);

  const jumpToPick = useCallback((targetIndex: number) => {
    if (totalCards <= 1 || flyingDir !== null) return;
    clearLiveStackStyles();
    setIsDragging(false);
    setPreviewDir('next');
    setIndexState({ key: deckKey, index: ((targetIndex % totalCards) + totalCards) % totalCards });
  }, [clearLiveStackStyles, deckKey, flyingDir, totalCards]);

  useEffect(() => {
    if (totalCards <= 1) return;
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        commitLoopAdvance('left', 'next');
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        commitLoopAdvance('right', 'prev');
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [commitLoopAdvance, totalCards]);

  function handlePointerDown(e: ReactPointerEvent<HTMLElement>) {
    if (totalCards <= 1 || flyingDir !== null) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, select, textarea')) return;

    const now = performance.now();
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startTime: now,
      lastX: e.clientX,
      lastTime: now,
      currentDx: 0,
      currentDy: 0,
      lockedAxis: null,
      preview: 'next',
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
  }

  function handlePointerMove(e: ReactPointerEvent<HTMLElement>) {
    const state = dragRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;
    if (state.lockedAxis === null && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) {
      state.lockedAxis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
    }
    if (state.lockedAxis === 'y') return;

    const now = performance.now();
    if (now - state.lastTime >= 16) {
      state.lastX = e.clientX;
      state.lastTime = now;
    }
    state.currentDx = dx;
    state.currentDy = dy * 0.14;

    const nextPreview: 'next' | 'prev' = dx > 0 ? 'prev' : 'next';
    if (nextPreview !== state.preview) {
      state.preview = nextPreview;
      setPreviewDir(nextPreview);
    }
    applyLiveStackStyles(state.currentDx, state.currentDy, nextPreview);
  }

  function finishPointerDrag(e: ReactPointerEvent<HTMLElement>, canceled = false) {
    const state = dragRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (canceled || state.lockedAxis === 'y') {
      setIsDragging(false);
      clearLiveStackStyles();
      return;
    }
    const dx = e.clientX - state.startX;
    const now = performance.now();
    const overallV = dx / Math.max(1, now - state.startTime);
    const recentDt = now - state.lastTime;
    const recentV = recentDt > 0 && recentDt < 140 ? (e.clientX - state.lastX) / recentDt : overallV;
    const velocityX = Math.abs(recentV) > Math.abs(overallV) ? recentV : overallV;
    const outcome = resolveSwipeOutcome({ dx, velocityX });
    const step = resolveStepForSwipe(outcome);
    if (outcome === 'swipe-left' && step) {
      commitLoopAdvance('left', step);
    } else if (outcome === 'swipe-right' && step) {
      commitLoopAdvance('right', step);
    } else {
      setIsDragging(false);
      clearLiveStackStyles();
    }
  }

  if (totalCards === 0) {
    if (openTaskCount === 0 && snoozedCount === 0) {
      return (
        <section className="picks-empty-wrap" aria-label="Now recommendations">
          <div className="surface-card now-empty-card">
            <div className="flex items-center gap-4">
              <RaquoMascot mood="curious" size="md" />
              <div>
                <p className="card-kicker" style={{ marginBottom: '0.25rem' }}>Top picks</p>
                <h2>Add one thing on your mind</h2>
              </div>
            </div>
            <p>Capture one study task or life errand and Raquo will suggest your best realistic move for this window.</p>
            <div className="row-actions">
              <button className="btn-primary" type="button" onClick={onOpenCapture}>
                <Plus size={18} aria-hidden="true" />
                <span>Add a task</span>
              </button>
              <button className="btn-ghost" type="button" onClick={() => onOpenBacklog('open')}>
                Browse Backlog
              </button>
            </div>
          </div>
        </section>
      );
    }
    return (
      <section className="picks-empty-wrap" aria-label="Now recommendations">
        <div className="surface-card now-empty-card">
          <div className="flex items-center gap-4">
            <RaquoMascot mood="cozy" size="md" />
            <div>
              <p className="card-kicker" style={{ marginBottom: '0.25rem' }}>Top picks</p>
              <h2>Nothing fits this gap right now</h2>
            </div>
          </div>
          <p>
            {isUsableGap
              ? 'No open tasks match your current energy and place. Capture a quick move or check your Backlog.'
              : 'Under 10m available. Capture a quick 10m-or-less step or adjust your gap above.'}
          </p>
          <div className="row-actions">
            <button className="btn-primary" type="button" onClick={onOpenCapture}>
              <Plus size={18} aria-hidden="true" />
              <span>Add a quick task</span>
            </button>
            <button className="btn-ghost" type="button" onClick={() => onOpenBacklog(snoozedCount > 0 ? 'snoozed' : 'open')}>
              {snoozedCount > 0 ? `View snoozed (${snoozedCount})` : 'Open Backlog'}
            </button>
          </div>
        </div>
      </section>
    );
  }

  const flyProgress = flyingDir !== null ? 1 : 0;

  function renderCardBody(item: DeckItem) {
    if (item.kind === 'guardrail') {
      const g = item.card;
      return (
        <>
          <div>
            <div className="card-kicker">
              <span className="kicker-rank">Pick #{item.rank}</span>
              <span aria-hidden="true">&middot;</span>
              <span className="kicker-accent-indigo">{g.badge}</span>
            </div>
            <h2 className="now-card-title">{g.title}</h2>
            <p className="now-card-meta">{g.subtitle}</p>
          </div>
          <div className="tiny-step-box">
            <span className="tiny-step-header">
              {g.kind === 'nightly_reset' ? <Moon size={15} aria-hidden="true" /> : <Sparkles size={15} aria-hidden="true" />}
              <span>Next calm move</span>
            </span>
            <p>{g.firstTinyStep}</p>
          </div>
          <div className="card-actions" role="group" aria-label="Guardrail actions">
            {g.kind === 'recovery_break' ? (
              <button
                type="button"
                className="btn-primary action-start"
                disabled={guardrailBusy}
                onClick={() => onLogBreak(g.suggestedMinutes)}
              >
                <Check size={18} aria-hidden="true" />
                <span>Log {g.suggestedMinutes}m break</span>
              </button>
            ) : (
              <button
                type="button"
                className="btn-primary action-start"
                disabled={guardrailBusy}
                onClick={onWindDown}
              >
                <Moon size={18} aria-hidden="true" />
                <span>Start wind-down</span>
              </button>
            )}
            {(openTaskCount > 0 || snoozedCount > 0) && (
              <button type="button" className="btn-ghost action-full" onClick={() => onOpenBacklog('open')}>
                Open Backlog
              </button>
            )}
          </div>
        </>
      );
    }

    if (item.kind === 'movement') {
      const m = item.card;
      return (
        <>
          <div>
            <div className="card-kicker">
              <span className="kicker-rank">Pick #{item.rank}</span>
              <span aria-hidden="true">&middot;</span>
              <span className="kicker-accent-teal">{m.badge}</span>
              <span aria-hidden="true">&middot;</span>
              <span className="tabular-nums">Optional {m.suggestedMinutes}m</span>
            </div>
            <h2 className="now-card-title">{m.title}</h2>
            <p className="now-card-meta">{m.subtitle}</p>
          </div>
          <div className="tiny-step-box">
            <span className="tiny-step-header">
              <Footprints size={15} aria-hidden="true" />
              <span>First 2-Minute Action</span>
            </span>
            <p>{m.firstTinyStep}</p>
          </div>
          <div className="card-actions" role="group" aria-label="Movement reset actions">
            <button
              type="button"
              className="btn-primary action-start"
              disabled={movementBusy}
              onClick={() => onCompleteMovement(m)}
            >
              <Check size={18} aria-hidden="true" />
              <span>
                {m.kind === 'campus_walk'
                  ? `Complete ${m.suggestedMinutes}m walk`
                  : `Complete ${m.suggestedMinutes}m workout`}
              </span>
            </button>
            <button
              type="button"
              className="btn-ghost action-full"
              disabled={movementBusy}
              onClick={() => onDismissMovement(m)}
            >
              Not today
            </button>
          </div>
        </>
      );
    }

    const card = item.card;
    const course = card.task.course_id !== null ? coursesById.get(card.task.course_id) : undefined;
    const goal = card.task.parent_goal_id !== null ? goalsById.get(card.task.parent_goal_id) : undefined;
    const isSplitSession = card.task.parent_goal_id !== null;
    const dueLabel = formatCalmDue(card.task.due_at, nowIso, timeZone);
    const displayTitle = hideTitles
      ? `${card.task.domain === 'errand' ? 'Errand' : 'Study block'} (${card.suggestedMinutes}m)`
      : card.task.title;
    const displayTinyStep = hideTitles
      ? 'Titles hidden for classroom privacy. Tap "Show titles" anytime.'
      : (card.task.first_tiny_step ?? DEFAULT_TINY_STEP);

    return (
      <>
        <div>
          <div className="card-kicker">
            <span className="kicker-rank">Pick #{item.rank}</span>
            <span aria-hidden="true">&middot;</span>
            {course && !hideTitles && (
              <span className="course-dot" style={{ backgroundColor: course.color_hex }} />
            )}
            <span>
              {course && !hideTitles ? course.code : card.task.domain === 'errand' ? 'Life / Errand' : 'Study'}
            </span>
            {goal && card.task.session_index !== null && (
              <>
                <span aria-hidden="true">&middot;</span>
                <span className="kicker-accent-indigo tabular-nums">
                  Session {card.task.session_index} of {goal.total_sessions}
                </span>
              </>
            )}
            {card.isStarterSprint && card.starterSprintLabel && (
              <>
                <span aria-hidden="true">&middot;</span>
                <span className="kicker-accent-amber">{card.starterSprintLabel}</span>
              </>
            )}
          </div>
          <h2 className="now-card-title">{displayTitle}</h2>
          <p className="now-card-meta tabular-nums">{formatDurationMeta(card, goal)}</p>
          <p className="meta-sub tabular-nums">
            {formatEnergyLabel(card.task.energy_level)} &middot; {formatContextLabel(card.task.context_tag)}
            {dueLabel ? ` \u00b7 ${dueLabel}` : ''}
          </p>
        </div>

        <div className="tiny-step-box">
          <span className="tiny-step-header">
            <Compass size={15} aria-hidden="true" />
            <span>First 2-Minute Action</span>
          </span>
          <p>{displayTinyStep}</p>
        </div>

        <div className="card-actions" role="group" aria-label="Card actions">
          <button
            type="button"
            className="btn-primary action-start"
            disabled={busyTaskId === card.task.id}
            onClick={() => onStart(card)}
          >
            <Play size={18} aria-hidden="true" />
            <span>Start</span>
          </button>
          {!isSplitSession && (
            <button
              type="button"
              className="btn-ghost"
              disabled={busyTaskId === card.task.id}
              onClick={() => onDone(card)}
            >
              <Check size={16} aria-hidden="true" />
              <span>Done</span>
            </button>
          )}
          <button
            type="button"
            className={isSplitSession ? 'btn-ghost action-full' : 'btn-ghost'}
            disabled={busyTaskId === card.task.id}
            onClick={() => onNotNow(card)}
          >
            <Clock3 size={16} aria-hidden="true" />
            <span>Not Now</span>
          </button>
          {!isSplitSession && (
            <button
              type="button"
              className="btn-ghost action-full btn-compact"
              disabled={busyTaskId === card.task.id}
              onClick={() => onPushDeadline(card.task)}
            >
              <CalendarClock size={16} aria-hidden="true" />
              <span>Deadline Pushed</span>
            </button>
          )}
        </div>
      </>
    );
  }

  return (
    <section className="now-deck-section picks-fullscreen-deck" aria-label="Top 3 picks">
      <div className="picks-deck-header">
        <span className="picks-counter tabular-nums" aria-live="polite">
          Pick {activeIndex + 1} of {totalCards}
        </span>
        {totalCards > 1 && (
          <div className="deck-nav-arrows" role="group" aria-label="Browse picks">
            <button
              type="button"
              className="btn-ghost btn-icon"
              aria-label="Previous pick"
              disabled={flyingDir !== null}
              onClick={() => commitLoopAdvance('right', 'prev')}
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="btn-ghost btn-icon"
              aria-label="Next pick"
              disabled={flyingDir !== null}
              onClick={() => commitLoopAdvance('left', 'next')}
            >
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {!isUsableGap && (
        <p className="notice picks-short-gap-notice">Under 10m available — showing quick 10m-or-less moves only.</p>
      )}

      {/* Layered Spotify-Wrapped / Tinder Swipe Stack (both left & right swipe advance & loop) */}
      <div
        className="picks-stack-stage"
        role="region"
        aria-label="Swipeable top picks stack"
      >
        {[...orderedIndices].reverse().map((itemIdx) => {
          const item = deckItems[itemIdx]!;
          const depth = orderedIndices.indexOf(itemIdx);
          const isFront = depth === 0;
          const variantClass = item.kind === 'guardrail'
            ? ' guardrail-card'
            : item.kind === 'movement'
              ? ' movement-card'
              : '';

          let style: CSSProperties | undefined;
          if (!isDragging) {
            if (isFront) {
              if (flyingDir === 'left') {
                style = { transform: 'translate3d(-118%, -12px, 0) rotate(-13deg)', opacity: 0 };
              } else if (flyingDir === 'right') {
                style = { transform: 'translate3d(118%, -12px, 0) rotate(13deg)', opacity: 0 };
              } else {
                style = { transform: 'translate3d(0, 0, 0) rotate(0deg)', opacity: 1 };
              }
            } else if (depth === 1) {
              const scale = 0.95 + flyProgress * 0.05;
              const y = 13 - flyProgress * 13;
              const opacity = 0.84 + flyProgress * 0.16;
              style = { transform: `translate3d(0, ${y}px, 0) scale(${scale})`, opacity };
            } else {
              const scale = 0.9 + flyProgress * 0.05;
              const y = 25 - flyProgress * 12;
              const opacity = 0.52 + flyProgress * 0.32;
              style = { transform: `translate3d(0, ${y}px, 0) scale(${scale})`, opacity };
            }
          }

          return (
            <article
              key={item.key}
              ref={(node) => {
                if (node) cardRefs.current.set(item.key, node);
                else cardRefs.current.delete(item.key);
              }}
              className={`now-card picks-stack-card depth-${depth}${variantClass}${isDragging ? ' dragging' : ''}${isFront && flyingDir ? ' flying' : ''}`}
              style={style}
              aria-hidden={!isFront}
              data-stack-depth={depth}
              onPointerDown={isFront ? handlePointerDown : undefined}
              onPointerMove={isFront ? handlePointerMove : undefined}
              onPointerUp={isFront ? (e) => finishPointerDrag(e, false) : undefined}
              onPointerCancel={isFront ? (e) => finishPointerDrag(e, true) : undefined}
            >
              {renderCardBody(item)}
            </article>
          );
        })}
      </div>

      <div className="picks-deck-footer">
        {totalCards > 1 && (
          <div className="deck-pagination" role="group" aria-label="Pick pagination">
            {deckItems.map((item, idx) => (
              <button
                key={item.key}
                type="button"
                className="deck-dot-btn"
                aria-label={`Show pick ${idx + 1} of ${totalCards}`}
                aria-pressed={idx === activeIndex}
                onClick={() => jumpToPick(idx)}
              >
                <span className={idx === activeIndex ? 'deck-dot active' : 'deck-dot'} />
              </button>
            ))}
          </div>
        )}
        <p className="picks-swipe-hint">
          {totalCards > 1 ? 'Swipe left for next \u00b7 right for previous' : 'Ready when you are'}
          {' \u00b7 '}
          <button
            type="button"
            className="picks-explore-link"
            onClick={() => onOpenBacklog('open')}
          >
            Browse all tasks
          </button>
        </p>
      </div>
    </section>
  );
}
