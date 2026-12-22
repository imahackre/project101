import { describe, expect, it } from 'vitest';
import {
  getNextLoopIndex,
  getOrderedStackIndices,
  getPrevLoopIndex,
  resolveStepForSwipe,
  resolveSwipeOutcome,
} from './cardStack';

describe('cardStack looping swipe engine', () => {
  it('loops indices seamlessly forward and backward across 3 picks', () => {
    expect(getNextLoopIndex(0, 3)).toBe(1);
    expect(getNextLoopIndex(1, 3)).toBe(2);
    expect(getNextLoopIndex(2, 3)).toBe(0);

    expect(getPrevLoopIndex(0, 3)).toBe(2);
    expect(getPrevLoopIndex(2, 3)).toBe(1);
    expect(getPrevLoopIndex(1, 3)).toBe(0);
    expect(getNextLoopIndex(0, 1)).toBe(0);
  });

  it('orders visible stack indices front-to-back for both next and previous previews', () => {
    expect(getOrderedStackIndices(0, 3, 'next')).toEqual([0, 1, 2]);
    expect(getOrderedStackIndices(1, 3, 'next')).toEqual([1, 2, 0]);
    expect(getOrderedStackIndices(2, 3, 'next')).toEqual([2, 0, 1]);

    expect(getOrderedStackIndices(0, 3, 'prev')).toEqual([0, 2, 1]);
    expect(getOrderedStackIndices(1, 3, 'prev')).toEqual([1, 0, 2]);
    expect(getOrderedStackIndices(2, 3, 'prev')).toEqual([2, 1, 0]);

    expect(getOrderedStackIndices(0, 2, 'prev')).toEqual([0, 1]);
    expect(getOrderedStackIndices(0, 1, 'prev')).toEqual([0]);
    expect(getOrderedStackIndices(0, 0, 'next')).toEqual([]);
  });

  it('maps swipe left to next pick and swipe right to previous pick', () => {
    expect(resolveSwipeOutcome({ dx: -85 })).toBe('swipe-left');
    expect(resolveSwipeOutcome({ dx: 90 })).toBe('swipe-right');
    expect(resolveSwipeOutcome({ dx: -40, velocityX: -0.6 })).toBe('swipe-left');
    expect(resolveSwipeOutcome({ dx: 35, velocityX: 0.55 })).toBe('swipe-right');
    expect(resolveSwipeOutcome({ dx: 25, velocityX: 0.1 })).toBe('cancel');
    expect(resolveSwipeOutcome({ dx: -15, velocityX: 0 })).toBe('cancel');

    expect(resolveStepForSwipe('swipe-left')).toBe('next');
    expect(resolveStepForSwipe('swipe-right')).toBe('prev');
    expect(resolveStepForSwipe('cancel')).toBeNull();
  });
});
