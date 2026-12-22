import { describe, expect, it } from 'vitest';
import {
  applyRubberBand,
  computeComfortableFocusScrollTop,
  computeSheetKeyboardMetrics,
  resolveSheetDragEnd,
  resolveSheetDragMotion,
} from './bottomSheet';

describe('bottomSheet keyboard metrics, focus scrolling, and fixed-size drag engine', () => {
  it('computes covered bottom height cleanly for closed, open, and panned iOS keyboards', () => {
    expect(computeSheetKeyboardMetrics({
      innerHeight: 844,
      visualViewport: { height: 844, offsetTop: 0 },
    })).toEqual({
      visualTop: 0, visualBottom: 844, keyboardHeight: 0, coveredBottomPx: 0, isKeyboardOpen: false,
    });

    // Standard iOS keyboard with accessory bar (no layout pan)
    expect(computeSheetKeyboardMetrics({
      innerHeight: 852,
      visualViewport: { height: 466, offsetTop: 0 },
    })).toEqual({
      visualTop: 0, visualBottom: 466, keyboardHeight: 386, coveredBottomPx: 386, isKeyboardOpen: true,
    });

    // iOS keyboard when Safari temporarily pans visualViewport.offsetTop > 0
    expect(computeSheetKeyboardMetrics({
      innerHeight: 852,
      visualViewport: { height: 466, offsetTop: 80 },
    })).toEqual({
      visualTop: 80, visualBottom: 546, keyboardHeight: 386, coveredBottomPx: 306, isKeyboardOpen: true,
    });

    const fallback = computeSheetKeyboardMetrics({ innerHeight: 844, visualViewport: null });
    expect(fallback.isKeyboardOpen).toBe(false);
    expect(fallback.coveredBottomPx).toBe(0);
    expect(fallback.visualBottom).toBe(844);
  });

  it('computes comfortable scrollTop so focused fields stay above the keyboard and below header', () => {
    // Already comfortably visible inside [100 + 20, 400 - 48] = [120, 352]
    expect(computeComfortableFocusScrollTop({
      bodyScrollTop: 40, bodyTop: 100, bodyHeight: 300, fieldTop: 160, fieldBottom: 206,
    })).toBeNull();

    // Near or behind keyboard edge: scrolls down to keep 48px clearance above keyboard
    expect(computeComfortableFocusScrollTop({
      bodyScrollTop: 0, bodyTop: 100, bodyHeight: 300, fieldTop: 340, fieldBottom: 386,
    })).toBe(34);

    // Clipped behind sticky sheet header: scrolls up to keep 20px top clearance
    expect(computeComfortableFocusScrollTop({
      bodyScrollTop: 120, bodyTop: 100, bodyHeight: 300, fieldTop: 95, fieldBottom: 141,
    })).toBe(95);

    // Compact landscape viewport: centers field without clipping its top
    expect(computeComfortableFocusScrollTop({
      bodyScrollTop: 20, bodyTop: 80, bodyHeight: 90, fieldTop: 150, fieldBottom: 196,
    })).toBe(68);
  });

  it('tracks downward drags 1:1 and uses subtle elastic rubber-band on upward drag without growing', () => {
    expect(applyRubberBand(0)).toBe(0);
    expect(applyRubberBand(24, 24)).toBeCloseTo(12, 5);
    expect(applyRubberBand(1000, 22)).toBeLessThan(22);

    const down = resolveSheetDragMotion({ dy: 100, canDismiss: true });
    expect(down.translateY).toBe(100);
    expect(down.backdropOpacity).toBeLessThan(1);

    const up = resolveSheetDragMotion({ dy: -160, canDismiss: true });
    expect(up.translateY).toBeLessThan(0);
    expect(up.translateY).toBeGreaterThan(-22);
    expect(up.backdropOpacity).toBe(1);

    const lockedDown = resolveSheetDragMotion({ dy: 100, canDismiss: false });
    expect(lockedDown.translateY).toBeGreaterThan(0);
    expect(lockedDown.translateY).toBeLessThan(32);
    expect(lockedDown.backdropOpacity).toBe(1);
  });

  it('dismisses on downward distance or velocity flick and snaps back on upward or short drags', () => {
    expect(resolveSheetDragEnd({ dy: 95, velocityY: 0.2, canDismiss: true })).toBe('dismiss');
    expect(resolveSheetDragEnd({ dy: 42, velocityY: 0.65, canDismiss: true })).toBe('dismiss');
    expect(resolveSheetDragEnd({ dy: 42, velocityY: 0.2, canDismiss: true })).toBe('snap');
    expect(resolveSheetDragEnd({ dy: 120, velocityY: 0.9, canDismiss: false })).toBe('snap');
    expect(resolveSheetDragEnd({ dy: -120, velocityY: -0.9, canDismiss: true })).toBe('snap');
  });
});
