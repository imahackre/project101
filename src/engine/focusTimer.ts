import { isUtcIso, nowUtcIso, type UtcIso } from './time';

export const ACTIVE_FOCUS_STORAGE_KEY = 'raquo:active_focus_session:v1';
export const EMA_MIN_MULTIPLIER = 0.75;
export const EMA_MAX_MULTIPLIER = 2.0;
export const EMA_ALPHA = 0.3;

/** Persisted in localStorage without task title or free-text PII (docs/DATA_INVENTORY.md). */
export interface ActiveFocusSession {
  taskId: number;
  sessionId: number | null;
  plannedMinutes: number;
  startedAt: UtcIso;
  pausedAt: UtcIso | null;
  pausedMs: number;
}

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const defaultStorage = (): KeyValueStorage | null =>
  typeof globalThis !== 'undefined' && 'localStorage' in globalThis ? globalThis.localStorage : null;

const clampEma = (v: number): number => Math.max(EMA_MIN_MULTIPLIER, Math.min(EMA_MAX_MULTIPLIER, Number.isFinite(v) ? v : 1.0));

export function createActiveFocusSession(input: {
  taskId: number; sessionId?: number | null; plannedMinutes: number; startedAt?: UtcIso;
}): ActiveFocusSession {
  const startedAt = input.startedAt ?? nowUtcIso();
  if (!isUtcIso(startedAt)) throw new RangeError('Expected valid UTC ISO-8601 timestamp');
  if (!Number.isInteger(input.plannedMinutes) || input.plannedMinutes < 1 || input.plannedMinutes > 600) {
    throw new RangeError('Planned minutes must be between 1 and 600');
  }
  return { taskId: input.taskId, sessionId: input.sessionId ?? null, plannedMinutes: input.plannedMinutes, startedAt, pausedAt: null, pausedMs: 0 };
}

export function computeElapsedFocusMs(session: ActiveFocusSession, nowIso: UtcIso): number {
  if (!isUtcIso(nowIso) || !isUtcIso(session.startedAt) || (session.pausedAt !== null && !isUtcIso(session.pausedAt))) {
    throw new RangeError('Expected valid UTC ISO-8601 timestamp');
  }
  const endMs = session.pausedAt !== null ? Date.parse(session.pausedAt) : Date.parse(nowIso);
  return Math.max(0, endMs - Date.parse(session.startedAt) - session.pausedMs);
}

export function computeElapsedFocusMinutes(session: ActiveFocusSession, nowIso: UtcIso): number {
  return Math.floor(computeElapsedFocusMs(session, nowIso) / 60_000);
}

export function formatFocusCountdown(remainingMs: number): string {
  const clampedMs = Number.isFinite(remainingMs) && remainingMs > 0 ? remainingMs : 0;
  const totalSeconds = Math.ceil(clampedMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

export function pauseFocusSession(session: ActiveFocusSession, nowIso: UtcIso): ActiveFocusSession {
  if (!isUtcIso(nowIso)) throw new RangeError('Expected valid UTC ISO-8601 timestamp');
  return session.pausedAt !== null ? session : { ...session, pausedAt: nowIso };
}

export function resumeFocusSession(session: ActiveFocusSession, nowIso: UtcIso): ActiveFocusSession {
  if (!isUtcIso(nowIso)) throw new RangeError('Expected valid UTC ISO-8601 timestamp');
  if (session.pausedAt === null) return session;
  return { ...session, pausedAt: null, pausedMs: session.pausedMs + Math.max(0, Date.parse(nowIso) - Date.parse(session.pausedAt)) };
}

/** Layer 3b EMA planning-fallacy calibrator: 0.7 * old + 0.3 * (actual / estimated), clamped to [0.75, 2.0]. */
export function computeNextEmaMultiplier(oldMultiplier: number, actualMinutes: number, estimatedMinutes: number): number {
  if (actualMinutes <= 0 || estimatedMinutes <= 0 || !Number.isFinite(actualMinutes) || !Number.isFinite(estimatedMinutes)) {
    return clampEma(oldMultiplier);
  }
  return clampEma((1 - EMA_ALPHA) * (Number.isFinite(oldMultiplier) ? oldMultiplier : 1.0) + EMA_ALPHA * (actualMinutes / estimatedMinutes));
}

export function saveActiveFocusSession(session: ActiveFocusSession, storage?: KeyValueStorage): void {
  const target = storage ?? defaultStorage();
  if (!target) return;
  try { target.setItem(ACTIVE_FOCUS_STORAGE_KEY, JSON.stringify(session)); } catch { /* ignore storage quota errors */ }
}

export function loadActiveFocusSession(storage?: KeyValueStorage): ActiveFocusSession | null {
  const target = storage ?? defaultStorage();
  if (!target) return null;
  try {
    const raw = target.getItem(ACTIVE_FOCUS_STORAGE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<ActiveFocusSession>;
    const okSid = p.sessionId === null || (typeof p.sessionId === 'number' && Number.isInteger(p.sessionId));
    const okPause = p.pausedAt === null || (typeof p.pausedAt === 'string' && isUtcIso(p.pausedAt));
    if (
      typeof p.taskId !== 'number' || !Number.isInteger(p.taskId) || !okSid || !okPause
      || typeof p.plannedMinutes !== 'number' || !Number.isInteger(p.plannedMinutes) || p.plannedMinutes < 1
      || typeof p.startedAt !== 'string' || !isUtcIso(p.startedAt)
      || typeof p.pausedMs !== 'number' || !Number.isFinite(p.pausedMs) || p.pausedMs < 0
    ) return null;
    return { taskId: p.taskId, sessionId: p.sessionId ?? null, plannedMinutes: p.plannedMinutes, startedAt: p.startedAt, pausedAt: p.pausedAt ?? null, pausedMs: p.pausedMs };
  } catch { return null; }
}

export function clearActiveFocusSession(storage?: KeyValueStorage): void {
  const target = storage ?? defaultStorage();
  if (!target) return;
  try { target.removeItem(ACTIVE_FOCUS_STORAGE_KEY); } catch { /* ignore storage errors */ }
}
