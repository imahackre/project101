import type { RaquoDatabase } from './database';
import type { ContextTag, EnergyLevel, TriageSession } from './types';
import { isUtcIso, nowUtcIso } from '../engine/time';

export interface TriageSessionDraft {
  energy_level: EnergyLevel;
  available_minutes: number;
  context_tag: ContextTag;
}

export async function recordTriageSession(
  db: RaquoDatabase,
  draft: TriageSessionDraft,
  nowIso = nowUtcIso(),
): Promise<TriageSession> {
  if (!Number.isInteger(draft.available_minutes) || draft.available_minutes < 0 || draft.available_minutes > 1440) {
    throw new RangeError('Available minutes must be between 0 and 1440');
  }
  if (!isUtcIso(nowIso)) {
    throw new RangeError('Expected valid UTC ISO-8601 timestamp');
  }
  const payload: Omit<TriageSession, 'id'> = {
    energy_level: draft.energy_level,
    available_minutes: draft.available_minutes,
    context_tag: draft.context_tag,
    created_at: nowIso,
  };
  const id = await db.triage_sessions.add(payload);
  return { id, ...payload };
}

export async function listTriageSessions(db: RaquoDatabase): Promise<TriageSession[]> {
  const rows = await db.triage_sessions.toArray();
  return rows.sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id);
}

export async function getLatestTriageSession(db: RaquoDatabase): Promise<TriageSession | null> {
  const rows = await listTriageSessions(db);
  return rows[0] ?? null;
}
