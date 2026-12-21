import { describe, expect, it } from 'vitest';
import {
  createDiagnosticLogger, extractSafeStackFrames, installGlobalErrorHandlers,
  sanitizeErrorName, stripPiiFields, type GlobalErrorTarget, type SafeErrorRecord,
} from './safeLogger';

const PII_TITLE = 'Therapy intake form';

describe('privacy-safe diagnostic logger and PII scrubber (SEC-02 T-02.1)', () => {
  it('records Dexie errorName and stack frames with zero PII on IndexedDB write failure (Scenario 2)', () => {
    const captured: SafeErrorRecord[] = [];
    const logger = createDiagnosticLogger((entry) => captured.push(entry));
    const err = new Error(`IndexedDB write failed for ${PII_TITLE}`);
    err.name = 'ConstraintError';
    err.stack = [
      `ConstraintError: IndexedDB write failed for ${PII_TITLE}`,
      '    at saveTask (src/db/tasks.ts:42:11)',
      '    at async handleSubmit (src/App.tsx:88:5)',
    ].join('\n');

    const entry = logger.logError(err, 'db', 'TASK_SAVE_FAILED', { tableCount: 9 }, '2026-12-21T04:00:00.000Z');
    expect(captured).toHaveLength(1);
    expect(entry).toEqual({
      timestamp: '2026-12-21T04:00:00.000Z',
      scope: 'db',
      code: 'TASK_SAVE_FAILED',
      errorName: 'ConstraintError',
      stackFrames: ['at saveTask (src/db/tasks.ts:42:11)', 'at async handleSubmit (src/App.tsx:88:5)'],
      meta: { tableCount: 9 },
    });
    expect(JSON.stringify(captured)).not.toContain(PII_TITLE);
  });

  it('redacts crafted error names and strips query-string PII from WebKit/Safari stack frames', () => {
    expect(sanitizeErrorName({ name: `Error: ${PII_TITLE}` })).toBe('UnknownError');
    expect(sanitizeErrorName('raw string error')).toBe('UnknownError');
    expect(sanitizeErrorName({ name: 'QuotaExceededError' })).toBe('QuotaExceededError');

    const safariErr = {
      name: 'AbortError',
      message: PII_TITLE,
      stack: [
        `saveTask@http://localhost:5173/src/db/tasks.ts?title=${encodeURIComponent(PII_TITLE)}:42:11`,
        'onClick@http://localhost:5173/src/App.tsx#draft:19:4',
      ].join('\n'),
    };
    const frames = extractSafeStackFrames(safariErr);
    expect(frames).toEqual([
      'saveTask@http://localhost:5173/src/db/tasks.ts:42:11',
      'onClick@http://localhost:5173/src/App.tsx:19:4',
    ]);
    expect(JSON.stringify(frames)).not.toContain('Therapy');
  });

  it('keeps only allowlisted finite numbers and booleans in stripPiiFields', () => {
    expect(stripPiiFields({
      title: PII_TITLE,
      first_tiny_step: 'Open clinic portal',
      name: 'CS215',
      course_name: 'Algorithms',
      block_title: 'Counseling',
      reflection: 'Exhausted',
      notes: 'Private note',
      message: PII_TITLE,
      description: 'Secret',
      arbitraryString: 'also dropped',
      nested: { title: PII_TITLE },
      badNum: Number.NaN,
      tableCount: 9,
      offline: true,
    })).toEqual({ tableCount: 9, offline: true });
  });

  it('captures unhandled error and rejection events without logging event messages or PII', () => {
    const errorListeners = new Set<(ev: { error?: unknown }) => void>();
    const rejectionListeners = new Set<(ev: { reason?: unknown }) => void>();
    const mockTarget: GlobalErrorTarget = {
      addEventListener(type: string, fn: unknown) {
        if (type === 'error') errorListeners.add(fn as (ev: { error?: unknown }) => void);
        else rejectionListeners.add(fn as (ev: { reason?: unknown }) => void);
      },
      removeEventListener(type: string, fn: unknown) {
        if (type === 'error') errorListeners.delete(fn as (ev: { error?: unknown }) => void);
        else rejectionListeners.delete(fn as (ev: { reason?: unknown }) => void);
      },
    };
    const logger = createDiagnosticLogger();
    const uninstall = installGlobalErrorHandlers(mockTarget, logger);
    const runtimeErr = Object.assign(new TypeError(PII_TITLE), { stack: `TypeError: ${PII_TITLE}\n    at createTask (src/App.tsx:12:3)` });
    for (const fn of errorListeners) fn({ error: runtimeErr });
    for (const fn of rejectionListeners) fn({ reason: { name: 'DatabaseClosedError', message: PII_TITLE } });

    expect(logger.getEntries().map((e) => [e.code, e.errorName])).toEqual([
      ['UNHANDLED_ERROR', 'TypeError'],
      ['UNHANDLED_REJECTION', 'DatabaseClosedError'],
    ]);
    expect(JSON.stringify(logger.getEntries())).not.toContain(PII_TITLE);
    uninstall();
    expect(errorListeners.size + rejectionListeners.size).toBe(0);
  });

  it('bounds the in-memory ring buffer and clears cleanly', () => {
    const logger = createDiagnosticLogger(undefined, 50);
    for (let i = 0; i < 55; i += 1) logger.logError(new Error('ignored'), 'engine', 'CODE_1', { idx: i });
    expect(logger.getEntries()).toHaveLength(50);
    expect(logger.getEntries()[0]?.meta).toEqual({ idx: 5 });
    logger.clear();
    expect(logger.getEntries()).toEqual([]);
  });
});
