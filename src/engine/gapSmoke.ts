export const MIN_USABLE_GAP_MINUTES = 10;

/**
 * Computes usable free gap minutes between two timestamps in epoch minutes.
 * Returns 0 when the window is inverted or shorter than the 10-minute minimum
 * defined in Blueprint Layer 1.
 */
export function computeUsableGapMinutes(
  startMinute: number,
  endMinute: number,
): number {
  const duration = endMinute - startMinute;
  if (duration < MIN_USABLE_GAP_MINUTES) {
    return 0;
  }
  return duration;
}
