export interface VisualViewportLike {
  height: number;
  offsetTop: number;
}

export interface SheetViewportMetrics {
  visualTop: number;
  visualBottom: number;
  keyboardHeight: number;
  coveredBottomPx: number;
  isKeyboardOpen: boolean;
}

export interface ComputeSheetKeyboardMetricsInput {
  innerHeight: number;
  visualViewport?: VisualViewportLike | null;
}

export interface ComfortableFocusScrollInput {
  bodyScrollTop: number;
  bodyTop: number;
  bodyHeight: number;
  fieldTop: number;
  fieldBottom: number;
  topClearance?: number;
  bottomClearance?: number;
}

export interface SheetDragMotionInput {
  dy: number;
  canDismiss: boolean;
}

export interface SheetDragMotion {
  translateY: number;
  backdropOpacity: number;
}

export interface SheetDragEndInput {
  dy: number;
  velocityY: number;
  canDismiss: boolean;
}

export type SheetDragEndAction = 'dismiss' | 'snap';

const KEYBOARD_OPEN_THRESHOLD_PX = 100;
const DEFAULT_TOP_CLEARANCE_PX = 20;
const DEFAULT_BOTTOM_CLEARANCE_PX = 48;

/**
 * Computes visual viewport and covered-bottom metrics when the iOS/Android
 * software keyboard opens, without detaching the sheet backdrop from the bottom.
 */
export function computeSheetKeyboardMetrics(input: ComputeSheetKeyboardMetricsInput): SheetViewportMetrics {
  const layoutHeight = Math.max(0, Math.round(input.innerHeight));
  const vv = input.visualViewport;
  if (!vv || !Number.isFinite(vv.height) || vv.height <= 0) {
    return {
      visualTop: 0,
      visualBottom: layoutHeight,
      keyboardHeight: 0,
      coveredBottomPx: 0,
      isKeyboardOpen: false,
    };
  }

  const visualTop = Math.max(0, Math.round(vv.offsetTop));
  const visualBottom = Math.round(vv.offsetTop + vv.height);
  const keyboardHeight = Math.max(0, Math.round(input.innerHeight - vv.height));
  const isKeyboardOpen = keyboardHeight >= KEYBOARD_OPEN_THRESHOLD_PX;
  const coveredBottomPx = isKeyboardOpen ? Math.max(0, Math.round(input.innerHeight - visualBottom)) : 0;

  return {
    visualTop,
    visualBottom,
    keyboardHeight,
    coveredBottomPx,
    isKeyboardOpen,
  };
}

/**
 * Computes the target `scrollTop` inside `.sheet-body` so a focused input field
 * remains comfortably visible below the sticky sheet header and above the keyboard.
 * Returns `null` when the field is already within the comfortable zone.
 */
export function computeComfortableFocusScrollTop(input: ComfortableFocusScrollInput): number | null {
  const { bodyScrollTop, bodyTop, bodyHeight, fieldTop, fieldBottom } = input;
  if (bodyHeight <= 0) return null;

  const topClearance = input.topClearance ?? DEFAULT_TOP_CLEARANCE_PX;
  const bottomClearance = input.bottomClearance ?? DEFAULT_BOTTOM_CLEARANCE_PX;
  const fieldHeight = Math.max(0, fieldBottom - fieldTop);
  const bodyBottom = bodyTop + bodyHeight;

  const safeTop = bodyTop + topClearance;
  const safeBottom = bodyBottom - bottomClearance;

  if (fieldTop >= safeTop && fieldBottom <= safeBottom) {
    return null;
  }

  // Very compact viewport (e.g. landscape with keyboard open): center field without clipping its top.
  if (bodyHeight < fieldHeight + topClearance + bottomClearance) {
    const fieldOffsetInContent = bodyScrollTop + (fieldTop - bodyTop);
    const centeredOffset = Math.max(12, (bodyHeight - fieldHeight) / 2);
    return Math.max(0, Math.round(fieldOffsetInContent - centeredOffset));
  }

  if (fieldTop < safeTop) {
    const delta = fieldTop - safeTop;
    return Math.max(0, Math.round(bodyScrollTop + delta));
  }

  const delta = fieldBottom - safeBottom;
  return Math.max(0, Math.round(bodyScrollTop + delta));
}

/** Smooth asymptotic iOS rubber-band damping for elastic drag resistance. */
export function applyRubberBand(overshoot: number, maxStretch = 24): number {
  if (overshoot === 0 || maxStretch <= 0) return 0;
  return (overshoot * maxStretch) / (Math.abs(overshoot) + maxStretch);
}

/**
 * Maps a live vertical drag delta (`dy`, positive = down, negative = up) to
 * visual transform and backdrop opacity without ever growing the sheet's height.
 */
export function resolveSheetDragMotion(input: SheetDragMotionInput): SheetDragMotion {
  const { dy, canDismiss } = input;

  if (dy > 0) {
    const translateY = canDismiss ? dy : applyRubberBand(dy, 32);
    const backdropOpacity = canDismiss ? Math.max(0.18, 1 - dy / 340) : 1;
    return { translateY, backdropOpacity };
  }

  if (dy < 0) {
    return {
      translateY: -applyRubberBand(-dy, 22),
      backdropOpacity: 1,
    };
  }

  return { translateY: 0, backdropOpacity: 1 };
}

/** Resolves whether releasing a sheet drag dismisses it or springs it back cleanly. */
export function resolveSheetDragEnd(input: SheetDragEndInput): SheetDragEndAction {
  const { dy, velocityY, canDismiss } = input;
  if (canDismiss && dy > 0 && (dy >= 90 || (dy >= 36 && velocityY >= 0.5))) {
    return 'dismiss';
  }
  return 'snap';
}
