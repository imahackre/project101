import Dexie, { type DexieOptions } from 'dexie';
import type { RaquoDatabase } from './database';

export interface DatabaseRecoverySnapshot {
  app: 'Raquo';
  schemaVersion: number;
  exportedAt: string;
  tables: Record<string, unknown[]>;
}

export type MigrationOpenResult =
  | { ok: true; database: RaquoDatabase }
  | {
      ok: false;
      errorName: string;
      recoverySnapshot: DatabaseRecoverySnapshot | null;
      recoveryJson: string | null;
      suggestedFilename: string | null;
    };

export async function exportDatabaseSnapshot(
  database: Dexie, schemaVersion: number, exportedAt = new Date().toISOString(),
): Promise<DatabaseRecoverySnapshot> {
  const tables: Record<string, unknown[]> = {};
  for (const table of database.tables) tables[table.name] = await table.toArray();
  return { app: 'Raquo', schemaVersion, exportedAt, tables };
}

export function serializeRecoverySnapshot(snapshot: DatabaseRecoverySnapshot): string {
  return JSON.stringify(snapshot, null, 2);
}

export function formatRecoveryFilename(exportedAt = new Date().toISOString()): string {
  return `raquo-recovery-${/^\d{4}-\d{2}-\d{2}/.exec(exportedAt)?.[0] ?? 'backup'}.json`;
}

export async function readExistingDatabaseSnapshot(
  dbName: string, options?: DexieOptions, exportedAt = new Date().toISOString(),
): Promise<DatabaseRecoverySnapshot | null> {
  const raw = new Dexie(dbName, options);
  try {
    await raw.open();
    return raw.tables.length === 0 ? null : await exportDatabaseSnapshot(raw, raw.verno, exportedAt);
  } catch {
    return null;
  } finally {
    raw.close();
  }
}

/**
 * Opens RaquoDatabase and, if a Dexie upgrade throws midway (NFR-08), reads the
 * intact pre-upgrade IndexedDB state dynamically into a JSON recovery snapshot
 * while returning only a PII-safe error name (SEC-02).
 */
export async function openWithMigrationRecovery(
  database: RaquoDatabase, options?: DexieOptions, exportedAt = new Date().toISOString(),
): Promise<MigrationOpenResult> {
  try {
    await database.open();
    return { ok: true, database };
  } catch (error: unknown) {
    database.close();
    const errorName = error instanceof Error ? error.name : 'UnknownError';
    const recoverySnapshot = await readExistingDatabaseSnapshot(database.name, options, exportedAt);
    return {
      ok: false, errorName, recoverySnapshot,
      recoveryJson: recoverySnapshot ? serializeRecoverySnapshot(recoverySnapshot) : null,
      suggestedFilename: recoverySnapshot ? formatRecoveryFilename(exportedAt) : null,
    };
  }
}
