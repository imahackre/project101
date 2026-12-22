import { useEffect, useState, type FormEvent } from 'react';
import { CalendarRange } from 'lucide-react';
import { formatCourseOptionLabel } from '../db/courses';
import type { Course, GoalType } from '../db/types';
import {
  formatGoalContrastLabel, planGoalChunks, validateGoalDraft, type GoalDraft,
} from '../engine/goalChunker';
import { addLocalDays, type LocalDate } from '../engine/time';

interface GoalCaptureFormProps {
  formId?: string;
  courses: readonly Course[];
  todayDate: LocalDate;
  onCreateGoal: (draft: GoalDraft) => Promise<void>;
  onClose: () => void;
  onStatusChange?: (status: { saving: boolean; canSubmit: boolean }) => void;
}

export function GoalCaptureForm({
  formId, courses, todayDate, onCreateGoal, onClose, onStatusChange,
}: GoalCaptureFormProps) {
  const [goalType, setGoalType] = useState<GoalType>('exam');
  const [title, setTitle] = useState('');
  const [totalInput, setTotalInput] = useState('210');
  const [dueDate, setDueDate] = useState<LocalDate>(() => addLocalDays(todayDate, 7));
  const [courseId, setCourseId] = useState<number | null>(null);
  const [tinyStep, setTinyStep] = useState('');
  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const parsedTotal = totalInput.trim() === '' ? Number.NaN : Number(totalInput);
  const draft: GoalDraft = {
    title, goal_type: goalType, total_est_minutes: parsedTotal, due_date: dueDate,
    course_id: courseId, first_tiny_step: tinyStep,
  };
  const errors = validateGoalDraft(draft, todayDate);
  const hasErrors = Object.keys(errors).length > 0;
  const preview = !errors.total_est_minutes && !errors.due_date
    ? planGoalChunks({ title: title.trim() || 'Goal', due_date: dueDate, total_est_minutes: parsedTotal }, todayDate)
    : null;
  const canSubmit = title.trim().length > 0;

  useEffect(() => {
    onStatusChange?.({ saving, canSubmit });
  }, [saving, canSubmit, onStatusChange]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setAttempted(true);
    if (hasErrors) return;
    setSaving(true);
    setSubmitError(null);
    try {
      await onCreateGoal(draft);
      onClose();
    } catch (err: unknown) {
      setSubmitError(err instanceof RangeError ? err.message : 'Unable to save goal');
    } finally { setSaving(false); }
  }

  return (
    <form id={formId} className="form-grid form-grid-datetime" noValidate onSubmit={(e) => { void handleSubmit(e); }}>
      <div className="segmented field-full" role="group" aria-label="Goal type">
        <button
          type="button"
          className={`seg-btn${goalType === 'exam' ? ' active' : ''}`}
          aria-pressed={goalType === 'exam'}
          onClick={() => setGoalType('exam')}
        >
          Exam
        </button>
        <button
          type="button"
          className={`seg-btn${goalType === 'project' ? ' active' : ''}`}
          aria-pressed={goalType === 'project'}
          onClick={() => setGoalType('project')}
        >
          Project
        </button>
      </div>
      <div className="field field-full">
        <label htmlFor="goal-title">Goal title</label>
        <input
          id="goal-title"
          type="text"
          maxLength={100}
          autoFocus
          placeholder="e.g. Algorithms Midterm"
          value={title}
          aria-invalid={Boolean(attempted && errors.title)}
          onChange={(e) => { setTitle(e.target.value); setSubmitError(null); }}
        />
        {attempted && errors.title && <span className="field-error" role="alert">{errors.title}</span>}
      </div>
      <div className="field">
        <label htmlFor="goal-mins">Total study time (min)</label>
        <input
          id="goal-mins"
          type="number"
          min={61}
          max={2400}
          value={totalInput}
          aria-invalid={Boolean(errors.total_est_minutes)}
          onChange={(e) => { setTotalInput(e.target.value); setSubmitError(null); }}
        />
        {errors.total_est_minutes && <span className="field-error" role="alert">{errors.total_est_minutes}</span>}
      </div>
      <div className="field">
        <label htmlFor="goal-due">Due date</label>
        <input
          id="goal-due"
          type="date"
          value={dueDate}
          aria-invalid={Boolean(errors.due_date)}
          onChange={(e) => { setDueDate(e.target.value); setSubmitError(null); }}
        />
        {errors.due_date && <span className="field-error" role="alert">{errors.due_date}</span>}
      </div>
      <div className="field field-full">
        <label htmlFor="goal-course">Course (optional)</label>
        <select
          id="goal-course"
          value={courseId ?? ''}
          onChange={(e) => setCourseId(e.target.value ? Number(e.target.value) : null)}
        >
          <option value="">None</option>
          {courses.map((c) => <option key={c.id} value={c.id}>{formatCourseOptionLabel(c)}</option>)}
        </select>
        {courses.length === 0 && (
          <span className="meta-sub">Add a class in Schedule to link goals to a course.</span>
        )}
      </div>
      <div className="field field-full">
        <label htmlFor="goal-tiny">First 2-Minute Action (optional)</label>
        <input
          id="goal-tiny"
          type="text"
          maxLength={160}
          placeholder="e.g. Review lecture 1 notes"
          value={tinyStep}
          onChange={(e) => setTinyStep(e.target.value)}
        />
        {errors.first_tiny_step && <span className="field-error" role="alert">{errors.first_tiny_step}</span>}
      </div>
      {preview && (
        <div className="tiny-step-box field-full">
          <span className="tiny-step-header">
            <CalendarRange size={15} aria-hidden="true" />
            <span>Spaced plan preview</span>
          </span>
          <p className="tabular-nums">
            {preview.totalSessions} sessions ({formatGoalContrastLabel(preview.chunks[0]?.minutes ?? 35, parsedTotal)})
            {' '}across {preview.chunks[0]?.targetDate} to {preview.chunks[preview.chunks.length - 1]?.targetDate}.
          </p>
          {preview.spacingNotice && <p className="notice" role="status">{preview.spacingNotice}</p>}
        </div>
      )}
      {submitError && <span className="field-error field-full" role="alert">{submitError}</span>}
    </form>
  );
}
