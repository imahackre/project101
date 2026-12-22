import { useState, type FormEvent } from 'react';
import { formatCourseOptionLabel } from '../db/courses';
import {
  DEFAULT_QUICK_CAPTURE_DRAFT, validateQuickCaptureDraft,
  type QuickCaptureDraft, type TaskValidationErrors,
} from '../db/tasks';
import type { ContextTag, Course, EnergyLevel, PriorityWeight } from '../db/types';
import type { GoalDraft } from '../engine/goalChunker';
import type { LocalDate } from '../engine/time';
import { BottomSheet } from './BottomSheet';
import { GoalCaptureForm } from './GoalCaptureForm';

const ENERGIES: readonly EnergyLevel[] = ['low', 'medium', 'high'];
const CONTEXTS: readonly ContextTag[] = ['any', 'phone', 'laptop', 'campus', 'home'];
const PRIORITIES: readonly PriorityWeight[] = ['low', 'medium', 'high'];

interface QuickCaptureSheetProps {
  courses: readonly Course[];
  todayDate: LocalDate;
  onCreateTask: (draft: QuickCaptureDraft) => Promise<void>;
  onCreateGoal: (draft: GoalDraft) => Promise<void>;
  onClose: () => void;
}

export function QuickCaptureSheet({
  courses, todayDate, onCreateTask, onCreateGoal, onClose,
}: QuickCaptureSheetProps) {
  const [mode, setMode] = useState<'task' | 'goal'>('task');
  const [draft, setDraft] = useState<Required<QuickCaptureDraft>>(DEFAULT_QUICK_CAPTURE_DRAFT);
  const [errors, setErrors] = useState<TaskValidationErrors>({});
  const [saving, setSaving] = useState(false);
  const [goalBusy, setGoalBusy] = useState(false);
  const [goalCanSubmit, setGoalCanSubmit] = useState(false);

  const titleBlank = draft.title.trim().length === 0;
  const activeFormId = mode === 'goal' ? 'quick-capture-goal-form' : 'quick-capture-task-form';
  const confirmDisabled = mode === 'goal' ? (goalBusy || !goalCanSubmit) : (saving || titleBlank);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const normalizedDraft: Required<QuickCaptureDraft> = draft.domain === 'errand'
      ? { ...draft, course_id: null }
      : draft;
    const nextErrors = validateQuickCaptureDraft(normalizedDraft);
    if (Object.keys(nextErrors).length > 0) { setErrors(nextErrors); return; }
    setSaving(true);
    try {
      await onCreateTask(normalizedDraft);
      onClose();
    } finally { setSaving(false); }
  }

  return (
    <BottomSheet
      ariaLabel="Quick Capture"
      title="Quick Capture"
      dismissible={!saving && !goalBusy}
      onClose={onClose}
      confirmAction={{
        formId: activeFormId,
        disabled: confirmDisabled,
        ariaLabel: mode === 'goal' ? 'Save goal' : 'Save task',
      }}
    >
      <div className="segmented" style={{ marginBottom: '0.9rem' }} role="group" aria-label="Capture type">
        <button
          type="button"
          className={`seg-btn${mode === 'task' ? ' active' : ''}`}
          aria-pressed={mode === 'task'}
          onClick={() => setMode('task')}
        >
          Quick Task
        </button>
        <button
          type="button"
          className={`seg-btn${mode === 'goal' ? ' active' : ''}`}
          aria-pressed={mode === 'goal'}
          onClick={() => setMode('goal')}
        >
          Exam / Project Goal
        </button>
      </div>

      {mode === 'goal' ? (
        <GoalCaptureForm
          formId="quick-capture-goal-form"
          courses={courses}
          todayDate={todayDate}
          onCreateGoal={onCreateGoal}
          onClose={onClose}
          onStatusChange={(status) => {
            setGoalBusy(status.saving);
            setGoalCanSubmit(status.canSubmit);
          }}
        />
      ) : (
        <form id="quick-capture-task-form" className="form-grid" noValidate onSubmit={(e) => { void handleSubmit(e); }}>
            <div className="segmented field-full" role="group" aria-label="Task domain">
              <button
                type="button"
                className={`seg-btn${draft.domain === 'study' ? ' active' : ''}`}
                aria-pressed={draft.domain === 'study'}
                onClick={() => setDraft({ ...draft, domain: 'study' })}
              >
                Study
              </button>
              <button
                type="button"
                className={`seg-btn${draft.domain === 'errand' ? ' active' : ''}`}
                aria-pressed={draft.domain === 'errand'}
                onClick={() => setDraft({ ...draft, domain: 'errand', course_id: null })}
              >
                Life / Errand
              </button>
            </div>
            <div className="field field-full">
              <label htmlFor="qc-title">Title</label>
              <input
                id="qc-title"
                type="text"
                maxLength={120}
                autoFocus
                placeholder={draft.domain === 'errand' ? 'e.g. Submit scholarship form' : 'e.g. Read Chapter 4 notes'}
                value={draft.title}
                onChange={(e) => { setDraft({ ...draft, title: e.target.value }); setErrors({ ...errors, title: undefined }); }}
              />
              {(titleBlank || errors.title) && (
                <span className="field-error" role="status">{titleBlank ? 'Add a title' : errors.title}</span>
              )}
            </div>
            <div className="field">
              <label htmlFor="qc-mins">Duration (min)</label>
              <input
                id="qc-mins"
                type="number"
                min={5}
                max={600}
                value={draft.est_minutes}
                onChange={(e) => { setDraft({ ...draft, est_minutes: Number(e.target.value) }); setErrors({ ...errors, est_minutes: undefined }); }}
              />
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
            {draft.domain === 'study' && (
              <div className="field field-full">
                <label htmlFor="qc-course">Course (optional)</label>
                <select
                  id="qc-course"
                  value={draft.course_id ?? ''}
                  onChange={(e) => setDraft({ ...draft, course_id: e.target.value ? Number(e.target.value) : null })}
                >
                  <option value="">None</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>{formatCourseOptionLabel(c)}</option>
                  ))}
                </select>
                {courses.length === 0 && (
                  <span className="meta-sub">Add a class in Schedule to choose a course here.</span>
                )}
              </div>
            )}
            <div className="field field-full">
              <label htmlFor="qc-tiny">First 2-Minute Action (optional)</label>
              <input
                id="qc-tiny"
                type="text"
                maxLength={160}
                placeholder="e.g. Open the registrar portal"
                value={draft.first_tiny_step ?? ''}
                onChange={(e) => setDraft({ ...draft, first_tiny_step: e.target.value })}
              />
            </div>
            <label className="check-row field-full" htmlFor="qc-heavy">
              <input
                id="qc-heavy"
                type="checkbox"
                checked={draft.is_heavy === 1}
                onChange={(e) => setDraft({ ...draft, is_heavy: e.target.checked ? 1 : 0 })}
              />
              <span>Feels Heavy (wrap as a 15–20m starter sprint)</span>
            </label>
          </form>
        )}
    </BottomSheet>
  );
}
