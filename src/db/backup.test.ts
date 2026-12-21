import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { eraseAllLocalData } from '../privacy/eraseAllData';
import {
  exportBackupJson, INVALID_BACKUP_ERROR, MAX_BACKUP_BYTES, OVERSIZED_BACKUP_ERROR,
  parseAndValidateBackupJson, restoreBackupAtomically, UNSUPPORTED_SCHEMA_ERROR,
} from './backup';
import { createCourse } from './courses';
import { createRaquoDatabase, ensureUserSettings, type RaquoDatabase } from './database';
import { saveFixedBlock } from './fixedBlocks';
import { upsertBlockException, upsertNightlyReflection } from './integrity';
import { createQuickTask } from './tasks';

describe('Local JSON data export and backup restore (SEC-04 T-04.1)', () => {
  let idb: IDBFactory;
  let dbName: string;
  let db: RaquoDatabase;

  beforeEach(async () => {
    idb = new IDBFactory();
    dbName = `raquo-bak-${Math.random().toString(36).slice(2)}`;
    db = createRaquoDatabase(dbName, { indexedDB: idb, IDBKeyRange });
    await ensureUserSettings(db, '2026-12-21T08:00:00.000Z');
  });
  afterEach(async () => { db.close(); await db.delete(); });

  it('Scenario 1: exports 8 open tasks and 4 fixed blocks, erases local storage, and restores atomically', async () => {
    await db.user_settings.update(1, { onboarding_completed: 1, target_bedtime: '22:45' });
    const course = await createCourse(db, { code: 'CS215', name: 'Algorithms' }, '2026-12-21T08:05:00.000Z');
    for (let i = 1; i <= 8; i += 1) await createQuickTask(db, { title: `Study task ${i}`, course_id: course.id }, '2026-12-21T09:00:00.000Z');
    const blockIds: number[] = [];
    for (let d = 0; d < 4; d += 1) {
      const saved = await saveFixedBlock(db, { title: `Lecture ${d + 1}`, course_id: course.id, block_type: 'class', day_of_week: d as 0 | 1 | 2 | 3, start_time: '10:00', end_time: '11:30', location_tag: 'campus' });
      blockIds.push(saved.record.id);
    }
    await upsertBlockException(db, { fixed_block_id: blockIds[0]!, exception_date: '2026-12-21', action: 'canceled', new_start_time: null, new_end_time: null, created_at: '2026-12-21T09:10:00.000Z' });
    await upsertNightlyReflection(db, { reflection_date: '2026-12-20', blocker_reason: 'on_track', tasks_completed: 4, focus_minutes: 90, created_at: '2026-12-20T22:00:00.000Z' });

    const exported = await exportBackupJson(db, '2026-12-21T10:00:00.000Z');
    expect(exported.filename).toBe('raquo-backup-2026-12-21.json');
    expect(exported.counts).toMatchObject({ tasks: 8, fixed_blocks: 4, courses: 1, block_exceptions: 1, nightly_reflections: 1 });

    await eraseAllLocalData({ confirmedBothSteps: true, database: db, localStorage: null, sessionStorage: null, caches: null });
    await db.open();
    expect(await db.tasks.count()).toBe(0);

    const parsed = parseAndValidateBackupJson(exported.json);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.preview.strippedFieldCount).toBe(0);
    await restoreBackupAtomically(db, parsed.preview.payload);

    expect([await db.tasks.count(), await db.fixed_blocks.count(), await db.courses.count(), await db.block_exceptions.count(), await db.nightly_reflections.count()])
      .toEqual([8, 4, 1, 1, 1]);
    expect((await db.user_settings.get(1))?.target_bedtime).toBe('22:45');
  });

  it('Scenario 2: malformed JSON fails cleanly and leaves 5 existing tasks untouched', async () => {
    for (let i = 1; i <= 5; i += 1) await createQuickTask(db, { title: `Active task ${i}` }, '2026-12-21T09:00:00.000Z');
    expect(parseAndValidateBackupJson('{malformed json')).toEqual({ ok: false, error: INVALID_BACKUP_ERROR });
    expect(await db.tasks.count()).toBe(5);
  });

  it('rejects oversized >5 MB files, mismatched schema versions, and malformed rows without leaking PII', async () => {
    const exported = await exportBackupJson(db, '2026-12-21T10:00:00.000Z');
    expect(parseAndValidateBackupJson(exported.json, MAX_BACKUP_BYTES + 1)).toEqual({ ok: false, error: OVERSIZED_BACKUP_ERROR });
    expect(parseAndValidateBackupJson(JSON.stringify({ ...exported.payload, schemaVersion: 99 }))).toEqual({ ok: false, error: UNSUPPORTED_SCHEMA_ERROR });

    const secret = 'Private Therapy Intake';
    const badRow = JSON.stringify({ ...exported.payload, tables: { ...exported.payload.tables, tasks: [{ id: 1, title: secret, domain: 'invalid_enum' }] } });
    const failed = parseAndValidateBackupJson(badRow);
    expect(failed).toEqual({ ok: false, error: INVALID_BACKUP_ERROR });
    if (!failed.ok) expect(failed.error).not.toContain(secret);
  });

  it('strips unexpected and __proto__ keys and rolls back atomically on transaction failure', async () => {
    const t = await createQuickTask(db, { title: 'Original safe task' }, '2026-12-21T09:00:00.000Z');
    const exported = await exportBackupJson(db, '2026-12-21T10:00:00.000Z');
    const injectedJson = exported.json.replace(`"id": ${t.id},`, `"id": ${t.id}, "evilExtra": "<script>", "__proto__": { "polluted": true },`);
    const parsed = parseAndValidateBackupJson(injectedJson);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.preview.strippedFieldCount).toBe(2);
    expect('evilExtra' in (parsed.preview.payload.tables.tasks[0] as unknown as Record<string, unknown>)).toBe(false);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();

    const dupTask = parsed.preview.payload.tables.tasks[0]!;
    await expect(restoreBackupAtomically(db, { ...parsed.preview.payload, tables: { ...parsed.preview.payload.tables, tasks: [dupTask, { ...dupTask }] } })).rejects.toThrow();
    expect((await db.tasks.toArray()).map((row) => row.title)).toEqual(['Original safe task']);
  });
});
