import { useState, type FormEvent } from 'react';
import {
  COURSE_COLOR_PRESETS, DEFAULT_COURSE_COLOR, validateCourseDraft, type CourseDraft,
} from '../db/courses';
import {
  DEFAULT_QUICK_CAPTURE_DRAFT, validateQuickCaptureDraft,
  type QuickCaptureDraft, type TaskValidationErrors,
} from '../db/tasks';
import type { ContextTag, Course, EnergyLevel, PriorityWeight } from '../db/types';
import type { GoalDraft } from '../engine/goalChunker';
import type { LocalDate } from '../engine/time';
import { GoalCaptureForm } from './GoalCaptureForm';

const ENERGIES: readonly EnergyLevel[] = ['low', 'medium', 'high'];
const CONTEXTS: readonly ContextTag[] = ['any', 'phone', 'laptop', 'campus', 'home'];
const PRIORITIES: readonly PriorityWeight[] = ['low', 'medium', 'high'];

interface QuickCaptureSheetProps {
  courses: readonly Course[];
  todayDate: LocalDate;
  onCreateTask: (draft: QuickCaptureDraft) => Promise<void>;
  onCreateGoal: (draft: GoalDraft) => Promise<void>;
  onCreateCourse: (draft: CourseDraft) => Promise<Course>;
  onClose: () => void;
}

export function QuickCaptureSheet({
  courses, todayDate, onCreateTask, onCreateGoal, onCreateCourse, onClose,
}: QuickCaptureSheetProps) {
  const [mode, setMode] = useState<'task' | 'goal'>('task');
  const [draft, setDraft] = useState<Required<QuickCaptureDraft>>(DEFAULT_QUICK_CAPTURE_DRAFT);
  const [errors, setErrors] = useState<TaskValidationErrors>({});
  const [saving, setSaving] = useState(false);
  const [showNewCourse, setShowNewCourse] = useState(false);
  const [courseDraft, setCourseDraft] = useState<CourseDraft>({ code: '', name: '', color_hex: DEFAULT_COURSE_COLOR });
  const [courseError, setCourseError] = useState<string | null>(null);

  const titleBlank = draft.title.trim().length === 0;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const nextErrors = validateQuickCaptureDraft(draft);
    if (Object.keys(nextErrors).length > 0) { setErrors(nextErrors); return; }
    setSaving(true);
    try {
      await onCreateTask(draft);
      onClose();
    } finally { setSaving(false); }
  }

  async function handleAddCourse() {
    const firstErr = Object.values(validateCourseDraft(courseDraft))[0];
    if (firstErr) { setCourseError(firstErr); return; }
    try {
      const created = await onCreateCourse(courseDraft);
      setDraft({ ...draft, course_id: created.id });
      setCourseDraft({ code: '', name: '', color_hex: DEFAULT_COURSE_COLOR });
      setCourseError(null);
      setShowNewCourse(false);
    } catch (err: unknown) {
      setCourseError(err instanceof RangeError ? err.message : 'Unable to save course');
    }
  }

  return (
    <div className="sheet-backdrop" role="dialog" aria-modal="true" aria-label="Quick Capture">
      <div className="sheet-panel">
        <div className="header-row">
          <h2>Quick Capture</h2>
          <button className="btn-ghost" type="button" onClick={onClose}>Close</button>
        </div>
        <div className="segmented" style={{ marginBottom: '0.75rem' }} role="group" aria-label="Capture type">
          <button type="button" className={`seg-btn${mode === 'task' ? ' active' : ''}`}
            aria-pressed={mode === 'task'} onClick={() => setMode('task')}>Quick Task</button>
          <button type="button" className={`seg-btn${mode === 'goal' ? ' active' : ''}`}
            aria-pressed={mode === 'goal'} onClick={() => setMode('goal')}>Exam / Project Goal</button>
        </div>
        {mode === 'goal' ? (
          <GoalCaptureForm courses={courses} todayDate={todayDate} onCreateGoal={onCreateGoal} onClose={onClose} />
        ) : (
        <form className="form-grid" noValidate onSubmit={(e) => { void handleSubmit(e); }}>
          <div className="segmented field-full" role="group" aria-label="Task domain">
            <button type="button" className={`seg-btn${draft.domain === 'study' ? ' active' : ''}`}
              aria-pressed={draft.domain === 'study'} onClick={() => setDraft({ ...draft, domain: 'study' })}>Study</button>
            <button type="button" className={`seg-btn${draft.domain === 'errand' ? ' active' : ''}`}
              aria-pressed={draft.domain === 'errand'} onClick={() => setDraft({ ...draft, domain: 'errand' })}>Life / Errand</button>
          </div>
          <div className="field field-full">
            <label htmlFor="qc-title">Title</label>
            <input id="qc-title" type="text" maxLength={120} autoFocus placeholder="e.g. Submit scholarship form"
              value={draft.title} onChange={(e) => { setDraft({ ...draft, title: e.target.value }); setErrors({ ...errors, title: undefined }); }} />
            {(titleBlank || errors.title) && <span className="field-error" role="status">{titleBlank ? 'Add a title' : errors.title}</span>}
          </div>
          <div className="field">
            <label htmlFor="qc-mins">Duration (min)</label>
            <input id="qc-mins" type="number" min={5} max={600} value={draft.est_minutes}
              onChange={(e) => { setDraft({ ...draft, est_minutes: Number(e.target.value) }); setErrors({ ...errors, est_minutes: undefined }); }} />
            {errors.est_minutes && <span className="field-error" role="alert">{errors.est_minutes}</span>}
          </div>
          <div className="field">
            <label htmlFor="qc-energy">Energy</label>
            <select id="qc-energy" value={draft.energy_level} onChange={(e) => setDraft({ ...draft, energy_level: e.target.value as EnergyLevel })}>
              {ENERGIES.map((lvl) => <option key={lvl} value={lvl}>{lvl}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="qc-context">Context</label>
            <select id="qc-context" value={draft.context_tag} onChange={(e) => setDraft({ ...draft, context_tag: e.target.value as ContextTag })}>
              {CONTEXTS.map((ctx) => <option key={ctx} value={ctx}>{ctx}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="qc-priority">Priority</label>
            <select id="qc-priority" value={draft.priority_weight} onChange={(e) => setDraft({ ...draft, priority_weight: e.target.value as PriorityWeight })}>
              {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div className="field field-full">
            <div className="header-row">
              <label htmlFor="qc-course">Course (optional)</label>
              <button className="btn-ghost" type="button" onClick={() => { setShowNewCourse(!showNewCourse); setCourseError(null); }}>
                {showNewCourse ? 'Hide course form' : '+ Course'}
              </button>
            </div>
            <select id="qc-course" value={draft.course_id ?? ''} onChange={(e) => setDraft({ ...draft, course_id: e.target.value ? Number(e.target.value) : null })}>
              <option value="">None</option>
              {courses.map((c) => <option key={c.id} value={c.id}>{c.code} - {c.name}</option>)}
            </select>
          </div>
          {showNewCourse && (
            <div className="inline-course field-full">
              <input type="text" maxLength={20} placeholder="Code (e.g. CS215)" aria-label="Course code" value={courseDraft.code}
                onChange={(e) => setCourseDraft({ ...courseDraft, code: e.target.value })} />
              <input type="text" maxLength={80} placeholder="Course name" aria-label="Course name" value={courseDraft.name}
                onChange={(e) => setCourseDraft({ ...courseDraft, name: e.target.value })} />
              <div className="swatch-row" role="group" aria-label="Course color">
                {COURSE_COLOR_PRESETS.map((hex) => (
                  <button key={hex} type="button" aria-label={`Color ${hex}`} aria-pressed={courseDraft.color_hex === hex}
                    className={`swatch${courseDraft.color_hex === hex ? ' active' : ''}`}
                    style={{ backgroundColor: hex }} onClick={() => setCourseDraft({ ...courseDraft, color_hex: hex })} />
                ))}
              </div>
              {courseError && <span className="field-error" role="alert">{courseError}</span>}
              <button className="btn-ghost" type="button" onClick={() => { void handleAddCourse(); }}>Add course</button>
            </div>
          )}
          <div className="field field-full">
            <label htmlFor="qc-tiny">First 2-Minute Action (optional)</label>
            <input id="qc-tiny" type="text" maxLength={160} placeholder="e.g. Open the registrar portal"
              value={draft.first_tiny_step ?? ''} onChange={(e) => setDraft({ ...draft, first_tiny_step: e.target.value })} />
          </div>
          <label className="check-row field-full" htmlFor="qc-heavy">
            <input id="qc-heavy" type="checkbox" checked={draft.is_heavy === 1}
              onChange={(e) => setDraft({ ...draft, is_heavy: e.target.checked ? 1 : 0 })} />
            <span>Feels Heavy (wrap as a 15-20m starter sprint)</span>
          </label>
          <div className="row-actions field-full">
            <button className="btn-primary" type="submit" disabled={saving || titleBlank}>Save</button>
            <button className="btn-ghost" type="button" onClick={onClose}>Cancel</button>
          </div>
        </form>
        )}
      </div>
    </div>
  );
}
