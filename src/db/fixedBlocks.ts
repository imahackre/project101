import type { RaquoDatabase } from './database';
import { deleteFixedBlock } from './integrity';
import type { BinaryFlag, BlockType, DayOfWeek, FixedBlock, LocationTag } from './types';
import { parseHHMM, type HHMM } from '../engine/time';

export const OVERLAP_NOTICE = 'Overlaps an existing block; free gaps will merge them';
const MAX_TITLE_LENGTH = 120;

export interface FixedBlockDraft {
  course_id?: number | null; title: string; block_type: BlockType; day_of_week: DayOfWeek;
  start_time: HHMM; end_time: HHMM; location_tag: LocationTag; is_active?: BinaryFlag;
}

export interface FixedBlockValidationErrors { title?: string; start_time?: string; end_time?: string }
export interface SaveFixedBlockResult { record: FixedBlock; overlappingIds: number[]; overlapNotice: string | null }

function tryParseHHMM(value: HHMM): number | null {
  try { return parseHHMM(value); } catch { return null; }
}

export function validateFixedBlockDraft(draft: FixedBlockDraft): FixedBlockValidationErrors {
  const errors: FixedBlockValidationErrors = {};
  const title = draft.title.trim();
  if (title.length === 0) errors.title = 'Add a title';
  else if (title.length > MAX_TITLE_LENGTH) errors.title = 'Title must be 120 characters or fewer';
  const startMin = tryParseHHMM(draft.start_time);
  const endMin = tryParseHHMM(draft.end_time);
  if (startMin === null) errors.start_time = 'Enter a valid time (HH:MM)';
  if (endMin === null) errors.end_time = 'Enter a valid time (HH:MM)';
  if (startMin !== null && endMin !== null && endMin <= startMin) {
    errors.end_time = 'End time must be after start time';
  }
  return errors;
}

export function findOverlappingFixedBlocks(
  draft: Pick<FixedBlockDraft, 'day_of_week' | 'start_time' | 'end_time'>,
  existing: readonly FixedBlock[],
  excludeId?: number,
): FixedBlock[] {
  const start = tryParseHHMM(draft.start_time);
  const end = tryParseHHMM(draft.end_time);
  if (start === null || end === null || end <= start) return [];
  return existing
    .filter((b) => {
      if (b.is_active !== 1 || b.id === excludeId || b.day_of_week !== draft.day_of_week) return false;
      const bStart = tryParseHHMM(b.start_time);
      const bEnd = tryParseHHMM(b.end_time);
      return bStart !== null && bEnd !== null && start < bEnd && bStart < end;
    })
    .sort((a, b) => a.start_time.localeCompare(b.start_time) || a.id - b.id);
}

export async function listFixedBlocks(db: RaquoDatabase): Promise<FixedBlock[]> {
  const rows = await db.fixed_blocks.toArray();
  return rows.sort(
    (a, b) => a.day_of_week - b.day_of_week
      || a.start_time.localeCompare(b.start_time)
      || a.end_time.localeCompare(b.end_time)
      || a.id - b.id,
  );
}

export async function saveFixedBlock(
  db: RaquoDatabase,
  draft: FixedBlockDraft,
  existingId?: number,
): Promise<SaveFixedBlockResult> {
  const firstError = Object.values(validateFixedBlockDraft(draft))[0];
  if (firstError !== undefined) throw new RangeError(firstError);

  return db.transaction('rw', db.fixed_blocks, async () => {
    const payload: Omit<FixedBlock, 'id'> = {
      course_id: draft.course_id ?? null, title: draft.title.trim(),
      block_type: draft.block_type, day_of_week: draft.day_of_week,
      start_time: draft.start_time, end_time: draft.end_time,
      location_tag: draft.location_tag, is_active: draft.is_active ?? 1,
    };
    const allBlocks = await db.fixed_blocks.toArray();
    const overlappingIds = payload.is_active === 1
      ? findOverlappingFixedBlocks(payload, allBlocks, existingId).map((b) => b.id)
      : [];
    const overlapNotice = overlappingIds.length > 0 ? OVERLAP_NOTICE : null;
    if (existingId !== undefined) {
      if ((await db.fixed_blocks.get(existingId)) === undefined) throw new Error('Fixed block not found');
      const record: FixedBlock = { id: existingId, ...payload };
      await db.fixed_blocks.put(record);
      return { record, overlappingIds, overlapNotice };
    }
    const id = await db.fixed_blocks.add(payload);
    return { record: { id, ...payload }, overlappingIds, overlapNotice };
  });
}

export async function toggleFixedBlockActive(
  db: RaquoDatabase,
  fixedBlockId: number,
  isActive: BinaryFlag,
): Promise<FixedBlock> {
  return db.transaction('rw', db.fixed_blocks, async () => {
    const existing = await db.fixed_blocks.get(fixedBlockId);
    if (existing === undefined) throw new Error('Fixed block not found');
    const updated: FixedBlock = { ...existing, is_active: isActive };
    await db.fixed_blocks.put(updated);
    return updated;
  });
}

export async function removeFixedBlock(db: RaquoDatabase, fixedBlockId: number): Promise<void> {
  await deleteFixedBlock(db, fixedBlockId);
}
