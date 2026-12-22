import { useMemo, useState, type FormEvent } from 'react';
import {
  findOverlappingFixedBlocks, OVERLAP_NOTICE, validateFixedBlockDraft,
  type FixedBlockDraft, type FixedBlockValidationErrors, type SaveFixedBlockResult,
} from '../db/fixedBlocks';
import type { BinaryFlag, BlockType, DayOfWeek, FixedBlock, LocationTag } from '../db/types';
import { buildWeeklyScheduleView, type ScheduleVisibility } from '../engine/views';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
const BLOCK_TYPES: readonly BlockType[] = ['class', 'workout', 'org', 'personal'];
const LOCATIONS: readonly LocationTag[] = ['campus', 'home', 'other'];
const EMPTY_DRAFT: FixedBlockDraft = {
  title: '', block_type: 'class', day_of_week: 0,
  start_time: '10:00', end_time: '11:30', location_tag: 'campus', is_active: 1,
};

interface WeeklyScheduleProps {
  blocks: readonly FixedBlock[];
  onSave: (draft: FixedBlockDraft, editingId?: number) => Promise<SaveFixedBlockResult>;
  onToggleActive: (id: number, isActive: BinaryFlag) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}

export function WeeklySchedule({ blocks, onSave, onToggleActive, onDelete }: WeeklyScheduleProps) {
  const [draft, setDraft] = useState<FixedBlockDraft>(EMPTY_DRAFT);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [errors, setErrors] = useState<FixedBlockValidationErrors>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [visibility, setVisibility] = useState<ScheduleVisibility>('active');

  const scheduleView = useMemo(() => buildWeeklyScheduleView(blocks, visibility), [blocks, visibility]);

  const liveOverlaps = useMemo(
    () => findOverlappingFixedBlocks(draft, blocks, editingId ?? undefined),
    [draft, blocks, editingId],
  );

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const nextErrors = validateFixedBlockDraft(draft);
    if (Object.keys(nextErrors).length > 0) { setErrors(nextErrors); return; }
    setSaving(true);
    try {
      const res = await onSave(draft, editingId ?? undefined);
      setNotice(res.overlapNotice ?? (editingId !== null ? 'Block updated.' : 'Block saved.'));
      setDraft(EMPTY_DRAFT);
      setEditingId(null);
      setErrors({});
    } finally { setSaving(false); }
  }

  function startEdit(b: FixedBlock) {
    setDraft({
      course_id: b.course_id, title: b.title, block_type: b.block_type, day_of_week: b.day_of_week,
      start_time: b.start_time, end_time: b.end_time, location_tag: b.location_tag, is_active: b.is_active,
    });
    setEditingId(b.id);
    setErrors({});
    setNotice(null);
  }

  return (
    <section className="status-card" aria-label="Weekly schedule editor">
      <h2>{editingId !== null ? 'Edit fixed block' : 'Weekly fixed blocks'}</h2>
      <form className="form-grid" noValidate onSubmit={(e) => { void handleSubmit(e); }}>
        <div className="field field-full">
          <label htmlFor="fb-title">Title</label>
          <input id="fb-title" type="text" maxLength={120} placeholder="e.g. CS215 Lecture" value={draft.title}
            onChange={(e) => { setDraft({ ...draft, title: e.target.value }); setErrors({ ...errors, title: undefined }); }} />
          {errors.title && <span className="field-error" role="alert">{errors.title}</span>}
        </div>
        <div className="field">
          <label htmlFor="fb-day">Day</label>
          <select id="fb-day" value={draft.day_of_week} onChange={(e) => setDraft({ ...draft, day_of_week: Number(e.target.value) as DayOfWeek })}>
            {DAYS.map((day, idx) => <option key={day} value={idx}>{day}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="fb-type">Type</label>
          <select id="fb-type" value={draft.block_type} onChange={(e) => setDraft({ ...draft, block_type: e.target.value as BlockType })}>
            {BLOCK_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="fb-start">Start</label>
          <input id="fb-start" type="time" value={draft.start_time}
            onChange={(e) => { setDraft({ ...draft, start_time: e.target.value }); setErrors({ ...errors, start_time: undefined, end_time: undefined }); }} />
          {errors.start_time && <span className="field-error" role="alert">{errors.start_time}</span>}
        </div>
        <div className="field">
          <label htmlFor="fb-end">End</label>
          <input id="fb-end" type="time" value={draft.end_time}
            onChange={(e) => { setDraft({ ...draft, end_time: e.target.value }); setErrors({ ...errors, end_time: undefined }); }} />
          {errors.end_time && <span className="field-error" role="alert">{errors.end_time}</span>}
        </div>
        <div className="field field-full">
          <label htmlFor="fb-loc">Location</label>
          <select id="fb-loc" value={draft.location_tag} onChange={(e) => setDraft({ ...draft, location_tag: e.target.value as LocationTag })}>
            {LOCATIONS.map((loc) => <option key={loc} value={loc}>{loc}</option>)}
          </select>
        </div>
        {liveOverlaps.length > 0 && <p className="notice field-full" role="status">{OVERLAP_NOTICE}</p>}
        {notice && liveOverlaps.length === 0 && <p className="notice field-full" role="status">{notice}</p>}
        <div className="row-actions field-full">
          <button className="btn-primary" type="submit" disabled={saving}>{editingId !== null ? 'Update block' : 'Save block'}</button>
          {editingId !== null && <button className="btn-ghost" type="button" onClick={() => { setDraft(EMPTY_DRAFT); setEditingId(null); setErrors({}); }}>Cancel</button>}
        </div>
      </form>
      {blocks.length === 0 ? <p className="empty-note">No fixed blocks yet. Add a class or routine above.</p> : (
        <div className="day-list">
          {scheduleView.pausedCount > 0 && (
            <div className="segmented" role="group" aria-label="Schedule block visibility">
              <button type="button" className={visibility === 'active' ? 'seg-btn active' : 'seg-btn'} onClick={() => setVisibility('active')}>
                Active ({scheduleView.activeCount})
              </button>
              <button type="button" className={visibility === 'all' ? 'seg-btn active' : 'seg-btn'} onClick={() => setVisibility('all')}>
                All ({scheduleView.totalCount})
              </button>
            </div>
          )}
          {scheduleView.groups.length === 0 ? (
            <p className="empty-note">No active fixed blocks right now. Switch to All to reactivate a paused block, or add one above.</p>
          ) : scheduleView.groups.map((group) => (
            <div key={group.label} className="day-group">
              <h3>{group.label}</h3>
              {group.blocks.map((b) => (
                <div key={b.id} className={`block-item${b.is_active === 0 ? ' inactive' : ''}`}>
                  <div>
                    <strong>{b.title}</strong>
                    <p className="block-meta">{b.start_time}-{b.end_time} &middot; {b.block_type} &middot; {b.location_tag}</p>
                  </div>
                  <div className="row-actions">
                    <button className="btn-ghost" type="button" aria-pressed={b.is_active === 1} onClick={() => { void onToggleActive(b.id, b.is_active === 1 ? 0 : 1); }}>{b.is_active === 1 ? 'Active' : 'Paused'}</button>
                    <button className="btn-ghost" type="button" onClick={() => startEdit(b)}>Edit</button>
                    <button className="btn-ghost" type="button" onClick={() => { void onDelete(b.id); }}>Delete</button>
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
