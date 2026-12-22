export type SwipeDirection = 'left' | 'right';
export type SwipeOutcome = 'swipe-left' | 'swipe-right' | 'cancel';
export type StackStep = 'next' | 'prev';

export const DEFAULT_SWIPE_THRESHOLD_PX = 72;
export const DEFAULT_SWIPE_VELOCITY_PX_PER_MS = 0.45;

/** Loops forward cleanly: 0 -> 1 -> 2 -> 0. */
export function getNextLoopIndex(current: number, total: number): number {
  if (total <= 1) return 0;
  return (((current % total) + total) % total + 1) % total;
}

/** Loops backward cleanly: 0 -> 2 -> 1 -> 0. */
export function getPrevLoopIndex(current: number, total: number): number {
  if (total <= 1) return 0;
  return (((current % total) + total) % total - 1 + total) % total;
}

/**
 * Returns up to 3 card indices ordered front-to-back for a layered Tinder / Spotify Wrapped stack.
 * Index 0 is the active interactive front card; behind-cards preview either the next or previous
 * looping pick so dragging left (next) or right (previous) reveals the matching destination card.
 */
export function getOrderedStackIndices(
  activeIndex: number,
  total: number,
  previewDirection: StackStep = 'next',
): number[] {
  if (total <= 0) return [];
  const start = ((activeIndex % total) + total) % total;
  const visibleCount = Math.min(3, total);
  const ordered: number[] = [start];
  if (visibleCount === 1) return ordered;

  if (previewDirection === 'prev') {
    const prev = getPrevLoopIndex(start, total);
    ordered.push(prev);
    if (visibleCount === 3) {
      const prevTwo = getPrevLoopIndex(prev, total);
      ordered.push(prevTwo);
    }
    return ordered;
  }

  for (let offset = 1; offset < visibleCount; offset += 1) {
    ordered.push((start + offset) % total);
  }
  return ordered;
}

/**
 * Evaluates a horizontal drag gesture past distance or flick velocity thresholds.
 */
export function resolveSwipeOutcome(input: {
  dx: number;
  velocityX?: number;
  thresholdPx?: number;
}): SwipeOutcome {
  const threshold = input.thresholdPx ?? DEFAULT_SWIPE_THRESHOLD_PX;
  const velocity = input.velocityX ?? 0;
  if (input.dx <= -threshold || (input.dx < -28 && velocity <= -DEFAULT_SWIPE_VELOCITY_PX_PER_MS)) {
    return 'swipe-left';
  }
  if (input.dx >= threshold || (input.dx > 28 && velocity >= DEFAULT_SWIPE_VELOCITY_PX_PER_MS)) {
    return 'swipe-right';
  }
  return 'cancel';
}

/**
 * Maps swipe outcome to looping navigation direction:
 * Swiping left advances to the next pick; swiping right goes back to the previous pick.
 */
export function resolveStepForSwipe(outcome: SwipeOutcome): StackStep | null {
  if (outcome === 'swipe-left') return 'next';
  if (outcome === 'swipe-right') return 'prev';
  return null;
}
