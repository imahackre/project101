import { shiftBlockTimes } from '../engine/blockExceptions';
import { isLocalDate, isUtcIso, nowUtcIso, type LocalDate, type UtcIso } from '../engine/time';
import type { RaquoDatabase } from './database';
import { upsertBlockException } from './integrity';
import type { BlockException } from './types';

export interface BlockExceptionUndoToken {
  kind: 'block_exception'; exceptionId: number; fixedBlockId: number;
  exceptionDate: LocalDate; previous: BlockException | null;
}
export interface BlockExceptionMutationResult { record: BlockException; undo: BlockExceptionUndoToken }

function validateMutationTimestamps(exceptionDate: LocalDate, nowIso?: UtcIso): UtcIso {
  if (!isLocalDate(exceptionDate)) throw new RangeError('Exception date must be YYYY-MM-DD');
  const resolved = nowIso ?? nowUtcIso();
  if (!isUtcIso(resolved)) throw new RangeError('Expected valid UTC ISO-8601 timestamp');
  return resolved;
}

const makeResult = (record: BlockException, previous: BlockException | null): BlockExceptionMutationResult => ({
  record,
  undo: {
    kind: 'block_exception', exceptionId: record.id,
    fixedBlockId: record.fixed_block_id, exceptionDate: record.exception_date, previous,
  },
});

export async function listBlockExceptions(db: RaquoDatabase): Promise<BlockException[]> {
  return db.block_exceptions.toArray();
}

/** Upserts a `canceled` exception for a fixed block on `exceptionDate` and returns an undo token. */
export async function cancelBlockForDate(
  db: RaquoDatabase,
  input: { fixedBlockId: number; exceptionDate: LocalDate; nowIso?: UtcIso },
): Promise<BlockExceptionMutationResult> {
  const nowIso = validateMutationTimestamps(input.exceptionDate, input.nowIso);
  const { record, previous } = await upsertBlockException(db, {
    fixed_block_id: input.fixedBlockId, exception_date: input.exceptionDate,
    action: 'canceled', new_start_time: null, new_end_time: null, created_at: nowIso,
  });
  return makeResult(record, previous);
}

/** Shifts a block's effective time on `exceptionDate` by `delayMinutes` and upserts in place with undo metadata. */
export async function rescheduleBlockForDate(
  db: RaquoDatabase,
  input: { fixedBlockId: number; exceptionDate: LocalDate; delayMinutes: number; nowIso?: UtcIso },
): Promise<BlockExceptionMutationResult> {
  const nowIso = validateMutationTimestamps(input.exceptionDate, input.nowIso);
  return db.transaction('rw', [db.fixed_blocks, db.block_exceptions], async () => {
    const block = await db.fixed_blocks.get(input.fixedBlockId);
    if (!block) throw new Error('Fixed block not found');
    const existing = await db.block_exceptions
      .where('[fixed_block_id+exception_date]').equals([input.fixedBlockId, input.exceptionDate]).first();
    const baseStart = existing?.action === 'rescheduled' && existing.new_start_time ? existing.new_start_time : block.start_time;
    const baseEnd = existing?.action === 'rescheduled' && existing.new_end_time ? existing.new_end_time : block.end_time;
    const shifted = shiftBlockTimes(baseStart, baseEnd, input.delayMinutes);
    const { record, previous } = await upsertBlockException(db, {
      fixed_block_id: input.fixedBlockId, exception_date: input.exceptionDate, action: 'rescheduled',
      new_start_time: shifted.startTime, new_end_time: shifted.endTime, created_at: nowIso,
    });
    return makeResult(record, previous);
  });
}

/** Restores the previous `block_exceptions` row or removes the newly created exception. */
export async function undoBlockException(
  db: RaquoDatabase,
  token: BlockExceptionUndoToken,
): Promise<BlockException | null> {
  return db.transaction('rw', db.block_exceptions, async () => {
    if (token.previous !== null) {
      await db.block_exceptions.put(token.previous);
      return token.previous;
    }
    await db.block_exceptions.delete(token.exceptionId);
    return null;
  });
}
