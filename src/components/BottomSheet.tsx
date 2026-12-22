import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent as ReactFocusEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, X } from 'lucide-react';
import {
  computeComfortableFocusScrollTop,
  computeSheetKeyboardMetrics,
  resolveSheetDragEnd,
  resolveSheetDragMotion,
  type SheetViewportMetrics,
} from '../engine/bottomSheet';

export interface BottomSheetConfirmAction {
  formId?: string;
  onClick?: () => void;
  disabled?: boolean;
  ariaLabel?: string;
}

interface BottomSheetProps {
  role?: 'dialog' | 'alertdialog';
  ariaLabel?: string;
  ariaLabelledBy?: string;
  panelClassName?: string;
  dismissible?: boolean;
  onClose?: () => void;
  /** Sticky iOS-style centered header title (stays locked while body scrolls). */
  title?: string;
  /** Shows the top-left X icon button when onClose is provided (defaults to true when title is set). */
  showCloseIcon?: boolean;
  /** Top-right Check (✓) button for add/edit sheets. */
  confirmAction?: BottomSheetConfirmAction;
  children: ReactNode;
}

interface DragTracker {
  pointerId: number;
  startY: number;
  startTime: number;
  lastY: number;
  lastTime: number;
}

const CLOSE_ANIMATION_MS = 190;
const FOCUSABLE_FIELD_SELECTOR =
  'input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]), textarea, select';

function readCurrentKeyboardMetrics(): SheetViewportMetrics {
  if (typeof window === 'undefined') {
    return { visualTop: 0, visualBottom: 0, keyboardHeight: 0, coveredBottomPx: 0, isKeyboardOpen: false };
  }
  return computeSheetKeyboardMetrics({
    innerHeight: window.innerHeight,
    visualViewport: window.visualViewport ?? null,
  });
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function isEditableField(el: Element | null): el is HTMLElement {
  return el instanceof HTMLElement && el.matches(FOCUSABLE_FIELD_SELECTOR);
}

export function BottomSheet({
  role = 'dialog',
  ariaLabel,
  ariaLabelledBy,
  panelClassName,
  dismissible = true,
  onClose,
  title,
  showCloseIcon,
  confirmAction,
  children,
}: BottomSheetProps) {
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragTracker | null>(null);
  const closingRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);
  const focusTimersRef = useRef<number[]>([]);
  const blurTimersRef = useRef<number[]>([]);
  const focusRafRef = useRef<number | null>(null);

  const [kbMetrics, setKbMetrics] = useState<SheetViewportMetrics>(() => readCurrentKeyboardMetrics());
  const [closing, setClosing] = useState(false);
  const [dragging, setDragging] = useState(false);

  const canDismiss = dismissible && typeof onClose === 'function';
  const hasHeader = Boolean(title);
  const renderCloseIcon = (showCloseIcon ?? hasHeader) && typeof onClose === 'function';

  const clearFocusTimers = useCallback(() => {
    if (focusRafRef.current !== null) {
      window.cancelAnimationFrame(focusRafRef.current);
      focusRafRef.current = null;
    }
    for (const id of focusTimersRef.current) {
      window.clearTimeout(id);
    }
    focusTimersRef.current = [];
  }, []);

  const clearBlurTimers = useCallback(() => {
    for (const id of blurTimersRef.current) {
      window.clearTimeout(id);
    }
    blurTimersRef.current = [];
  }, []);

  const clearLiveDragStyles = useCallback(() => {
    if (panelRef.current) panelRef.current.style.transform = '';
    if (backdropRef.current) backdropRef.current.style.opacity = '';
  }, []);

  const syncKeyboardMetrics = useCallback(() => {
    if (window.scrollY !== 0) {
      window.scrollTo(0, 0);
    }
    const next = readCurrentKeyboardMetrics();
    setKbMetrics((prev) => (
      prev.visualTop === next.visualTop
      && prev.visualBottom === next.visualBottom
      && prev.keyboardHeight === next.keyboardHeight
      && prev.coveredBottomPx === next.coveredBottomPx
      && prev.isKeyboardOpen === next.isKeyboardOpen
        ? prev
        : next
    ));
  }, []);

  const alignFocusedField = useCallback((target?: HTMLElement | null) => {
    const bodyEl = bodyRef.current;
    if (!bodyEl) return;
    const active = target ?? (
      document.activeElement instanceof HTMLElement && bodyEl.contains(document.activeElement)
        ? document.activeElement
        : null
    );
    if (!isEditableField(active) || !bodyEl.contains(active)) return;

    if (window.scrollY !== 0) {
      window.scrollTo(0, 0);
    }

    const metrics = readCurrentKeyboardMetrics();
    const bodyRect = bodyEl.getBoundingClientRect();
    const uncoveredBottom = Math.min(bodyRect.bottom, metrics.visualBottom);
    const uncoveredHeight = Math.max(0, uncoveredBottom - bodyRect.top);
    if (uncoveredHeight <= 0) return;

    const fieldWrapper = active.closest('.field') ?? active;
    const wrapperRect = fieldWrapper.getBoundingClientRect();
    const inputRect = active.getBoundingClientRect();
    const nextScrollTop = computeComfortableFocusScrollTop({
      bodyScrollTop: bodyEl.scrollTop,
      bodyTop: bodyRect.top,
      bodyHeight: uncoveredHeight,
      fieldTop: Math.min(wrapperRect.top, inputRect.top),
      fieldBottom: Math.max(wrapperRect.bottom, inputRect.bottom),
    });

    if (nextScrollTop !== null && Math.abs(nextScrollTop - bodyEl.scrollTop) > 2) {
      bodyEl.scrollTo({
        top: nextScrollTop,
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      });
    }
  }, []);

  const scheduleFocusAlignment = useCallback((target?: HTMLElement | null) => {
    clearBlurTimers();
    clearFocusTimers();
    focusRafRef.current = window.requestAnimationFrame(() => {
      focusRafRef.current = null;
      syncKeyboardMetrics();
      alignFocusedField(target);
    });
    focusTimersRef.current = [
      window.setTimeout(() => {
        syncKeyboardMetrics();
        alignFocusedField(target);
      }, 90),
      window.setTimeout(() => {
        syncKeyboardMetrics();
        alignFocusedField(target);
      }, 280),
    ];
  }, [alignFocusedField, clearBlurTimers, clearFocusTimers, syncKeyboardMetrics]);

  const requestClose = useCallback(() => {
    if (!canDismiss || closingRef.current) return;
    closingRef.current = true;
    const panelEl = panelRef.current;
    if (document.activeElement instanceof HTMLElement && panelEl?.contains(document.activeElement)) {
      document.activeElement.blur();
    }
    setDragging(false);
    setClosing(true);

    const delay = prefersReducedMotion() ? 0 : CLOSE_ANIMATION_MS;
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onClose?.();
    }, delay);
  }, [canDismiss, onClose]);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
      clearFocusTimers();
      clearBlurTimers();
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, [clearBlurTimers, clearFocusTimers]);

  // Track visualViewport so the sheet seamlessly cushions behind the keyboard and clears immediately when dismissed
  useEffect(() => {
    syncKeyboardMetrics();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', syncKeyboardMetrics);
    vv?.addEventListener('scroll', syncKeyboardMetrics);
    window.addEventListener('resize', syncKeyboardMetrics);
    return () => {
      vv?.removeEventListener('resize', syncKeyboardMetrics);
      vv?.removeEventListener('scroll', syncKeyboardMetrics);
      window.removeEventListener('resize', syncKeyboardMetrics);
    };
  }, [syncKeyboardMetrics]);

  // Re-align any auto-focused or active input when the keyboard finishes opening
  useEffect(() => {
    const bodyEl = bodyRef.current;
    if (!bodyEl || !kbMetrics.isKeyboardOpen) return;
    const active = document.activeElement;
    if (active instanceof HTMLElement && bodyEl.contains(active) && isEditableField(active)) {
      scheduleFocusAlignment(active);
    }
  }, [kbMetrics.isKeyboardOpen, kbMetrics.visualBottom, scheduleFocusAlignment]);

  // Animate Escape-to-close cleanly instead of unmounting abruptly
  useEffect(() => {
    if (!canDismiss) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      requestClose();
    }
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [canDismiss, requestClose]);

  // Direct DOM writes during active drag — zero React re-renders per frame (locked 120fps on iPhone)
  const applyDragMove = useCallback((clientY: number, state: DragTracker) => {
    const dy = clientY - state.startY;
    const now = Date.now();
    if (now - state.lastTime >= 16) {
      state.lastY = clientY;
      state.lastTime = now;
    }

    const { translateY, backdropOpacity } = resolveSheetDragMotion({ dy, canDismiss });
    if (panelRef.current) {
      panelRef.current.style.transform = translateY !== 0 ? `translate3d(0, ${translateY}px, 0)` : '';
    }
    if (backdropRef.current) {
      backdropRef.current.style.opacity = backdropOpacity < 1 ? String(backdropOpacity) : '';
    }
  }, [canDismiss]);

  const finishDrag = useCallback((clientY: number, state: DragTracker, cancelled: boolean) => {
    setDragging(false);
    if (cancelled) {
      clearLiveDragStyles();
      return;
    }

    const dy = clientY - state.startY;
    const now = Date.now();
    const overallVelocity = dy / Math.max(1, now - state.startTime);
    const recentDt = now - state.lastTime;
    const recentVelocity = recentDt > 0 && recentDt < 140
      ? (clientY - state.lastY) / recentDt
      : overallVelocity;
    const velocityY = Math.abs(recentVelocity) > Math.abs(overallVelocity)
      ? recentVelocity
      : overallVelocity;

    const action = resolveSheetDragEnd({ dy, velocityY, canDismiss });
    if (action === 'dismiss') {
      requestClose();
      return;
    }
    clearLiveDragStyles();
  }, [canDismiss, clearLiveDragStyles, requestClose]);

  function handleHeaderPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (closingRef.current) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if ((e.target as HTMLElement | null)?.closest('button, a, input, select, textarea')) return;

    const now = Date.now();
    dragRef.current = {
      pointerId: e.pointerId,
      startY: e.clientY,
      startTime: now,
      lastY: e.clientY,
      lastTime: now,
    };
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function handleHeaderPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    const state = dragRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    applyDragMove(e.clientY, state);
  }

  function handleHeaderPointerEnd(e: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) {
    const state = dragRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    dragRef.current = null;
    finishDrag(e.clientY, state, cancelled);
  }

  // Native non-passive touch handler on `.sheet-body` for seamless pull-down dismiss from top of body
  useEffect(() => {
    const bodyEl = bodyRef.current;
    if (!bodyEl) return;

    let touchStartX = 0;
    let touchStartY = 0;
    let touchId: number | null = null;
    let bodyDrag: DragTracker | null = null;
    let decided: 'none' | 'scroll' | 'sheet' = 'none';

    function findTouch(list: TouchList, id: number): Touch | null {
      for (let i = 0; i < list.length; i += 1) {
        const item = list.item(i);
        if (item && item.identifier === id) return item;
      }
      return null;
    }

    function onTouchStart(e: TouchEvent) {
      if (closingRef.current || e.touches.length !== 1) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('input[type="range"]')) return;
      const t = e.touches.item(0);
      if (!t) return;
      touchId = t.identifier;
      touchStartX = t.clientX;
      touchStartY = t.clientY;
      bodyDrag = null;
      decided = 'none';
    }

    function onTouchMove(e: TouchEvent) {
      if (touchId === null || !bodyEl) return;
      const t = findTouch(e.touches, touchId);
      if (!t) return;

      const dx = t.clientX - touchStartX;
      const dy = t.clientY - touchStartY;

      if (decided === 'none') {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        const isVertical = Math.abs(dy) > Math.abs(dx) * 1.2;
        const atTop = bodyEl.scrollTop <= 0;

        if (isVertical && dy > 0 && atTop && canDismiss) {
          decided = 'sheet';
        } else {
          decided = 'scroll';
          return;
        }

        const now = Date.now();
        bodyDrag = {
          pointerId: touchId,
          startY: t.clientY,
          startTime: now,
          lastY: t.clientY,
          lastTime: now,
        };
        setDragging(true);
      }

      if (decided === 'sheet' && bodyDrag) {
        if (e.cancelable) e.preventDefault();
        applyDragMove(t.clientY, bodyDrag);
      }
    }

    function onTouchEnd(e: TouchEvent) {
      if (touchId === null) return;
      const ended = findTouch(e.changedTouches, touchId);
      if (!ended) return;
      const activeDrag = bodyDrag;
      touchId = null;
      bodyDrag = null;
      decided = 'none';
      if (activeDrag) {
        finishDrag(ended.clientY, activeDrag, e.type === 'touchcancel');
      }
    }

    bodyEl.addEventListener('touchstart', onTouchStart, { passive: true });
    bodyEl.addEventListener('touchmove', onTouchMove, { passive: false });
    bodyEl.addEventListener('touchend', onTouchEnd, { passive: true });
    bodyEl.addEventListener('touchcancel', onTouchEnd, { passive: true });
    return () => {
      bodyEl.removeEventListener('touchstart', onTouchStart);
      bodyEl.removeEventListener('touchmove', onTouchMove);
      bodyEl.removeEventListener('touchend', onTouchEnd);
      bodyEl.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [applyDragMove, canDismiss, finishDrag]);

  function handleBodyFocusCapture(e: ReactFocusEvent<HTMLDivElement>) {
    if (isEditableField(e.target)) {
      scheduleFocusAlignment(e.target);
    }
  }

  function handleBodyBlurCapture() {
    clearBlurTimers();
    blurTimersRef.current = [
      window.setTimeout(syncKeyboardMetrics, 100),
      window.setTimeout(syncKeyboardMetrics, 300),
    ];
  }

  const panelStyle: CSSProperties | undefined = kbMetrics.isKeyboardOpen && kbMetrics.visualTop > 0
    ? { maxHeight: `calc(100% - ${kbMetrics.visualTop}px - max(12px, env(safe-area-inset-top)))` }
    : undefined;

  const bodyStyle: CSSProperties | undefined = kbMetrics.isKeyboardOpen && kbMetrics.coveredBottomPx > 0
    ? { paddingBottom: `${kbMetrics.coveredBottomPx + 20}px` }
    : undefined;

  const backdropClassName = [
    'sheet-backdrop',
    closing ? 'closing' : '',
  ].filter(Boolean).join(' ');

  const panelClasses = [
    'sheet-panel',
    panelClassName ?? '',
    dragging ? 'dragging' : '',
    closing ? 'closing' : '',
  ].filter(Boolean).join(' ');

  const sheetContent = (
    <div
      ref={backdropRef}
      className={backdropClassName}
      role={role}
      aria-modal="true"
      aria-label={ariaLabel ?? title}
      aria-labelledby={ariaLabelledBy}
      onClick={(e) => {
        if (canDismiss && e.target === e.currentTarget) {
          requestClose();
        }
      }}
    >
      <div
        ref={panelRef}
        className={panelClasses}
        style={panelStyle}
      >
        <div
          className={`sheet-top-sticky${hasHeader ? ' has-nav' : ''}${canDismiss ? ' draggable' : ''}`}
          onPointerDown={handleHeaderPointerDown}
          onPointerMove={handleHeaderPointerMove}
          onPointerUp={(e) => handleHeaderPointerEnd(e, false)}
          onPointerCancel={(e) => handleHeaderPointerEnd(e, true)}
        >
          <div className="sheet-grip-zone" aria-hidden="true">
            <div className="sheet-handle" />
          </div>

          {hasHeader && (
            <div className="sheet-nav-bar">
              <div className="sheet-nav-slot sheet-nav-left">
                {renderCloseIcon && (
                  <button
                    type="button"
                    className="sheet-nav-btn"
                    aria-label="Close"
                    disabled={!dismissible || closing}
                    onClick={requestClose}
                  >
                    <X size={19} aria-hidden="true" />
                  </button>
                )}
              </div>

              <h2 className="sheet-nav-title">{title}</h2>

              <div className="sheet-nav-slot sheet-nav-right">
                {confirmAction && (
                  <button
                    type={confirmAction.formId ? 'submit' : 'button'}
                    form={confirmAction.formId}
                    className="sheet-nav-btn sheet-nav-confirm"
                    aria-label={confirmAction.ariaLabel ?? 'Save'}
                    disabled={confirmAction.disabled || closing}
                    onClick={confirmAction.formId ? undefined : confirmAction.onClick}
                  >
                    <Check size={19} strokeWidth={2.6} aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        <div
          ref={bodyRef}
          className={`sheet-body${hasHeader ? ' with-nav' : ''}`}
          style={bodyStyle}
          onFocusCapture={handleBodyFocusCapture}
          onBlurCapture={handleBodyBlurCapture}
        >
          {children}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(sheetContent, document.body) : sheetContent;
}
