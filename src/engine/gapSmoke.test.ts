import { describe, expect, it } from 'vitest';
import { computeUsableGapMinutes, MIN_USABLE_GAP_MINUTES } from './gapSmoke';

describe('computeUsableGapMinutes', () => {
  it('returns the exact gap duration when at least 10 minutes', () => {
    expect(computeUsableGapMinutes(555, 600)).toBe(45);
  });

  it('accepts the exact 10-minute boundary', () => {
    expect(computeUsableGapMinutes(600, 600 + MIN_USABLE_GAP_MINUTES)).toBe(10);
  });

  it('returns 0 when the gap is shorter than 10 minutes', () => {
    expect(computeUsableGapMinutes(593, 600)).toBe(0);
  });

  it('returns 0 for zero-length or inverted intervals', () => {
    expect(computeUsableGapMinutes(600, 600)).toBe(0);
    expect(computeUsableGapMinutes(620, 600)).toBe(0);
  });
});
