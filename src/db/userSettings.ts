import {
  evaluateSleepOpportunity, validateSleepAnchors,
  type SleepAnchorDraft, type SleepOpportunitySummary,
} from '../engine/sleepAnchors';
import { isUtcIso, nowUtcIso, type UtcIso } from '../engine/time';
import { createDefaultUserSettings, ensureUserSettings, type RaquoDatabase } from './database';
import type { UserSettings } from './types';

export interface SaveSleepAnchorsResult {
  settings: UserSettings;
  sleepOpportunity: SleepOpportunitySummary;
}

export async function getUserSettings(db: RaquoDatabase, nowIso?: UtcIso): Promise<UserSettings> {
  return ensureUserSettings(db, nowIso);
}

/** Validates and transactionally upserts singleton `user_settings` (`id = 1`) while preserving `onboarding_completed`. */
export async function saveSleepAnchors(
  db: RaquoDatabase,
  draft: SleepAnchorDraft,
  nowIso: UtcIso = nowUtcIso(),
): Promise<SaveSleepAnchorsResult> {
  const firstError = Object.values(validateSleepAnchors(draft))[0];
  if (firstError !== undefined) throw new RangeError(firstError);
  if (!isUtcIso(nowIso)) throw new RangeError('Expected valid UTC ISO-8601 timestamp');

  const settings = await db.transaction('rw', db.user_settings, async () => {
    const existing = await db.user_settings.get(1);
    const base = existing ?? createDefaultUserSettings(nowIso);
    const updated: UserSettings = {
      ...base,
      id: 1,
      target_bedtime: draft.target_bedtime,
      anchor_wake_earliest: draft.anchor_wake_earliest,
      anchor_wake_latest: draft.anchor_wake_latest,
      default_commute_mins: draft.default_commute_mins,
      updated_at: nowIso,
    };
    await db.user_settings.put(updated);
    return updated;
  });

  return {
    settings,
    sleepOpportunity: evaluateSleepOpportunity(settings.target_bedtime, settings.anchor_wake_earliest),
  };
}
