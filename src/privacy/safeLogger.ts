export type DiagnosticScope = 'db' | 'engine' | 'ui' | 'pwa' | 'runtime';
export type SafeMeta = Record<string, number | boolean>;

export interface SafeErrorRecord {
  timestamp: string;
  scope: DiagnosticScope;
  code: string;
  errorName: string;
  stackFrames: string[];
  meta?: SafeMeta;
}

export interface DiagnosticLogger {
  logError: (
    error: unknown,
    scope: DiagnosticScope,
    code: string,
    meta?: SafeMeta,
    nowIso?: string,
  ) => SafeErrorRecord;
  getEntries: () => readonly SafeErrorRecord[];
  clear: () => void;
}

export interface GlobalErrorTarget {
  addEventListener(type: 'error', listener: (ev: { error?: unknown }) => void): void;
  addEventListener(type: 'unhandledrejection', listener: (ev: { reason?: unknown }) => void): void;
  removeEventListener(type: 'error', listener: (ev: { error?: unknown }) => void): void;
  removeEventListener(type: 'unhandledrejection', listener: (ev: { reason?: unknown }) => void): void;
}

export const PII_FIELD_KEYS = [
  'title', 'first_tiny_step', 'name', 'course_name',
  'block_title', 'reflection', 'notes', 'message', 'description',
] as const;

const PII_KEY_SET = new Set<string>(PII_FIELD_KEYS);
const SAFE_NAME_RE = /^[A-Za-z][A-Za-z0-9_.-]{0,63}$/;
const SAFE_CODE_RE = /^[A-Z0-9_]{1,64}$/;
const V8_FRAME_RE = /^\s*at\s+.+:\d+/;
const WEBKIT_FRAME_RE = /^[A-Za-z0-9_.$<>]*@.+:\d+/;
const QUERY_OR_HASH_RE = /[?#][^:)\s]*/g;

function readStringProp(error: unknown, prop: 'name' | 'message' | 'stack'): string {
  if (typeof error !== 'object' || error === null || !(prop in error)) return '';
  const value = (error as Record<string, unknown>)[prop];
  return typeof value === 'string' ? value : '';
}

export function sanitizeErrorName(error: unknown): string {
  const raw = readStringProp(error, 'name').trim();
  return SAFE_NAME_RE.test(raw) ? raw : 'UnknownError';
}

export function extractSafeStackFrames(error: unknown, maxFrames = 8): string[] {
  const stack = readStringProp(error, 'stack');
  if (!stack) return [];
  const rawMessage = readStringProp(error, 'message').trim();
  const frames: string[] = [];
  for (const line of stack.split('\n')) {
    if (frames.length >= maxFrames) break;
    if (!V8_FRAME_RE.test(line) && !WEBKIT_FRAME_RE.test(line)) continue;
    const cleaned = line.replace(QUERY_OR_HASH_RE, '').trim().slice(0, 160);
    if (rawMessage.length >= 4 && cleaned.includes(rawMessage)) continue;
    frames.push(cleaned);
  }
  return frames;
}

export function stripPiiFields(input: Record<string, unknown>): SafeMeta {
  const clean: SafeMeta = {};
  for (const [key, value] of Object.entries(input)) {
    if (PII_KEY_SET.has(key.toLowerCase())) continue;
    if (typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))) {
      clean[key] = value;
    }
  }
  return clean;
}

/** Allowlist-only diagnostic sanitizer: records error code, safe errorName, and stack frames with zero PII. */
export function sanitizeErrorForLog(
  error: unknown,
  scope: DiagnosticScope,
  code: string,
  meta?: SafeMeta,
  nowIso = new Date().toISOString(),
): SafeErrorRecord {
  const safeCode = SAFE_CODE_RE.test(code) ? code : 'UNKNOWN_CODE';
  const cleanMeta = meta ? stripPiiFields(meta) : undefined;
  return {
    timestamp: nowIso,
    scope,
    code: safeCode,
    errorName: sanitizeErrorName(error),
    stackFrames: extractSafeStackFrames(error),
    ...(cleanMeta && Object.keys(cleanMeta).length > 0 ? { meta: cleanMeta } : {}),
  };
}

export function createDiagnosticLogger(
  sink?: (entry: SafeErrorRecord) => void,
  maxEntries = 50,
): DiagnosticLogger {
  const entries: SafeErrorRecord[] = [];
  return {
    logError(error, scope, code, meta, nowIso) {
      const entry = sanitizeErrorForLog(error, scope, code, meta, nowIso);
      entries.push(entry);
      if (entries.length > maxEntries) entries.shift();
      sink?.(entry);
      return entry;
    },
    getEntries: () => [...entries],
    clear: () => { entries.length = 0; },
  };
}

export const diagnosticLogger = createDiagnosticLogger();
export const logSafeError = diagnosticLogger.logError;

export function installGlobalErrorHandlers(
  target: GlobalErrorTarget,
  logger: DiagnosticLogger = diagnosticLogger,
): () => void {
  const onError = (ev: { error?: unknown }) => {
    logger.logError(ev.error ?? null, 'runtime', 'UNHANDLED_ERROR');
  };
  const onRejection = (ev: { reason?: unknown }) => {
    logger.logError(ev.reason, 'runtime', 'UNHANDLED_REJECTION');
  };
  target.addEventListener('error', onError);
  target.addEventListener('unhandledrejection', onRejection);
  return () => {
    target.removeEventListener('error', onError);
    target.removeEventListener('unhandledrejection', onRejection);
  };
}
