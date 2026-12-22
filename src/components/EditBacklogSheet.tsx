import { useMemo, useState, type FormEvent } from 'react';
import { formatCourseOptionLabel } from '../db/courses';
import {
  validateGoalEditDraft,
  type GoalEditDraft,
  type GoalEditValidationErrors,
} from '../db/goals';
import {
  validateQuickCaptureDraft,
  type QuickCaptureDraft,
  type TaskValidationErrors,
} from '../db/tasks';
import type {
  ContextTag, Course, EnergyLevel, GoalType, PriorityWeight, Task,
} from '../db/types';
import { toLocalParts, type LocalDate } from '../engine/time';
import type { BacklogGoalGroupEntry } from '../engine/views';
import { BottomSheet } from './BottomSheet';

const ENERGIES: readonly EnergyLevel[] = ['low', 'medium', 'high'];
const CONTEXTS: readonly ContextTag[] = ['any', 'phone', 'laptop', 'campus', 'home'];
const PRIORITIES: readonly PriorityWeight[] = ['low', 'medium', 'high'];

export type EditingBacklogTarget =
  | { kind: 'task'; task: Task }
  | { kind: 'goal'; group: BacklogGoalGroupEntry };

interface EditBacklogSheetProps {
  target: EditingBacklogTarget;
  scheduleCourses: readonly Course[];
  coursesById: ReadonlyMap<number, Course>;
  todayDate: LocalDate;
  timeZone: string;
  onSaveTask: (taskId: number, draft: QuickCaptureDraft) => Promise<void>;
  onSaveGoal: (goalId: number, draft: GoalEditDraft) => Promise<void>;
  onClose: () => void;
}

export function EditBacklogSheet({
  target, scheduleCourses, coursesById, todayDate, timeZone, onSaveTask, onSaveGoal, onClose,
}: EditBacklogSheetProps) {
  const initialCourseId = target.kind === 'task' ? target.task.course_id : target.group.courseId;

  // Keep schedule courses as allowed options while preserving an existing linked course if still present.
  const courseOptions = useMemo(() => {
    if (initialCourseId === null) return scheduleCourses;
    if (scheduleCourses.some((c) => c.id === initialCourseId)) return scheduleCourses;
    const existing = coursesById.get(initialCourseId);
    return existing ? [existing, ...scheduleCourses] : scheduleCourses;
  }, [coursesById, initialCourseId, scheduleCourses]);

  if (target.kind === 'goal') {
    return (
      <EditGoalSheetInner
        group={target.group}
        courseOptions={courseOptions}
        todayDate={todayDate}
        timeZone={timeZone}
        onSaveGoal={onSaveGoal}
        onClose={onClose}
      />
    );
  }

  return (
    <EditTaskSheetInner
      task={target.task}
      courseOptions={courseOptions}
      onSaveTask={onSaveTask}
      onClose={onClose}
    />
  );
}

interface EditTaskSheetInnerProps {
  task: Task;
  courseOptions: readonly Course[];
  onSaveTask: (taskId: number, draft: QuickCaptureDraft) => Promise<void>;
  onClose: () => void;
}

function EditTaskSheetInner({ task, courseOptions, onSaveTask, onClose }: EditTaskSheetInnerProps) {
  const [draft, setDraft] = useState<Required<QuickCaptureDraft>>(() => ({
    title: task.title,
    domain: task.domain,
    est_minutes: task.est_minutes,
    energy_level: task.energy_level,
    context_tag: task.context_tag,
    priority_weight: task.priority_weight,
    course_id: task.domain === 'errand' ? null : task.course_id,
    first_tiny_step: task.first_tiny_step ?? '',
    is_heavy: task.is_heavy,
    due_at: task.due_at,
    target_date: task.target_date,
  }));
  const [errors, setErrors] = useState<TaskValidationErrors>({});
  const [saving, setSaving] = useState(false);

  const titleBlank = draft.title.trim().length === 0;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const normalizedDraft: Required<QuickCaptureDraft> = draft.domain === 'errand'
      ? { ...draft, course_id: null }
      : draft;
    const nextErrors = validateQuickCaptureDraft(normalizedDraft);
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }
    setSaving(true);
    try {
      await onSaveTask(task.id, normalizedDraft);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <BottomSheet
      ariaLabel="Edit task"
      title="Edit Task"
      dismissible={!saving}
      onClose={onClose}
      confirmAction={{
        formId: 'edit-task-form',
        disabled: saving || titleBlank,
        ariaLabel: 'Save task changes',
      }}
    >
      <form id="edit-task-form" className="form-grid" noValidate onSubmit={(e) => { void handleSubmit(e); }}>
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
            <label htmlFor="edit-task-title">Title</label>
            <input
              id="edit-task-title"
              type="text"
              maxLength={120}
              autoFocus
              value={draft.title}
              onChange={(e) => { setDraft({ ...draft, title: e.target.value }); setErrors({ ...errors, title: undefined }); }}
            />
            {(titleBlank || errors.title) && (
              <span className="field-error" role="status">{titleBlank ? 'Add a title' : errors.title}</span>
            )}
          </div>

          <div className="field">
            <label htmlFor="edit-task-mins">Duration (min)</label>
            <input
              id="edit-task-mins"
              type="number"
              min={5}
              max={600}
              value={draft.est_minutes}
              onChange={(e) => { setDraft({ ...draft, est_minutes: Number(e.target.value) }); setErrors({ ...errors, est_minutes: undefined }); }}
            />
            {errors.est_minutes && <span className="field-error" role="alert">{errors.est_minutes}</span>}
          </div>

          <div className="field">
            <label htmlFor="edit-task-energy">Energy</label>
            <select
              id="edit-task-energy"
              value={draft.energy_level}
              onChange={(e) => setDraft({ ...draft, energy_level: e.target.value as EnergyLevel })}
            >
              {ENERGIES.map((lvl) => <option key={lvl} value={lvl}>{lvl}</option>)}
            </select>
          </div>

          <div className="field">
            <label htmlFor="edit-task-context">Context</label>
            <select
              id="edit-task-context"
              value={draft.context_tag}
              onChange={(e) => setDraft({ ...draft, context_tag: e.target.value as ContextTag })}
            >
              {CONTEXTS.map((ctx) => <option key={ctx} value={ctx}>{ctx}</option>)}
            </select>
          </div>

          <div className="field">
            <label htmlFor="edit-task-priority">Priority</label>
            <select
              id="edit-task-priority"
              value={draft.priority_weight}
              onChange={(e) => setDraft({ ...draft, priority_weight: e.target.value as PriorityWeight })}
            >
              {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>

          {draft.domain === 'study' && (
            <div className="field field-full">
              <label htmlFor="edit-task-course">Course (optional)</label>
              <select
                id="edit-task-course"
                value={draft.course_id ?? ''}
                onChange={(e) => setDraft({ ...draft, course_id: e.target.value ? Number(e.target.value) : null })}
              >
                <option value="">None</option>
                {courseOptions.map((c) => (
                  <option key={c.id} value={c.id}>{formatCourseOptionLabel(c)}</option>
                ))}
              </select>
            </div>
          )}

          <div className="field field-full">
            <label htmlFor="edit-task-tiny">First 2-Minute Action (optional)</label>
            <input
              id="edit-task-tiny"
              type="text"
              maxLength={160}
              placeholder="e.g. Open the registrar portal"
              value={draft.first_tiny_step ?? ''}
              onChange={(e) => setDraft({ ...draft, first_tiny_step: e.target.value })}
            />
            {errors.first_tiny_step && <span className="field-error" role="alert">{errors.first_tiny_step}</span>}
          </div>

          <label className="check-row field-full" htmlFor="edit-task-heavy">
            <input
              id="edit-task-heavy"
              type="checkbox"
              checked={draft.is_heavy === 1}
              onChange={(e) => setDraft({ ...draft, is_heavy: e.target.checked ? 1 : 0 })}
            />
            <span>Feels Heavy (wrap as a 15–20m starter sprint)</span>
          </label>
      </form>
    </BottomSheet>
  );
}

interface EditGoalSheetInnerProps {
  group: BacklogGoalGroupEntry;
  courseOptions: readonly Course[];
  todayDate: LocalDate;
  timeZone: string;
  onSaveGoal: (goalId: number, draft: GoalEditDraft) => Promise<void>;
  onClose: () => void;
}

function EditGoalSheetInner({
  group, courseOptions, todayDate, timeZone, onSaveGoal, onClose,
}: EditGoalSheetInnerProps) {
  const initialDueDate = group.dueAt ? toLocalParts(group.dueAt, timeZone).date : todayDate;
  const initialTinyStep = group.sessions[0]?.task.first_tiny_step ?? '';

  const [goalType, setGoalType] = useState<GoalType>(group.goalType);
  const [title, setTitle] = useState(group.title);
  const [dueDate, setDueDate] = useState<LocalDate>(initialDueDate);
  const [courseId, setCourseId] = useState<number | null>(group.courseId);
  const [tinyStep, setTinyStep] = useState(initialTinyStep);
  const [errors, setErrors] = useState<GoalEditValidationErrors>({});
  const [saving, setSaving] = useState(false);

  const titleBlank = title.trim().length === 0;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const draft: GoalEditDraft = {
      title,
      goal_type: goalType,
      due_date: dueDate,
      course_id: courseId,
      first_tiny_step: tinyStep,
    };
    const nextErrors = validateGoalEditDraft(draft);
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }
    setSaving(true);
    try {
      await onSaveGoal(group.goalId, draft);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <BottomSheet
      ariaLabel="Edit goal"
      title="Edit Goal"
      dismissible={!saving}
      onClose={onClose}
      confirmAction={{
        formId: 'edit-goal-form',
        disabled: saving || titleBlank,
        ariaLabel: 'Save goal changes',
      }}
    >
      <form id="edit-goal-form" className="form-grid form-grid-datetime" noValidate onSubmit={(e) => { void handleSubmit(e); }}>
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
            <label htmlFor="edit-goal-title">Goal title</label>
            <input
              id="edit-goal-title"
              type="text"
              maxLength={100}
              autoFocus
              value={title}
              onChange={(e) => { setTitle(e.target.value); setErrors({ ...errors, title: undefined }); }}
            />
            {(titleBlank || errors.title) && (
              <span className="field-error" role="status">{titleBlank ? 'Add a goal title' : errors.title}</span>
            )}
          </div>

          <div className="field field-full">
            <label htmlFor="edit-goal-due">Due date</label>
            <input
              id="edit-goal-due"
              type="date"
              value={dueDate}
              onChange={(e) => { setDueDate(e.target.value); setErrors({ ...errors, due_date: undefined }); }}
            />
            {errors.due_date && <span className="field-error" role="alert">{errors.due_date}</span>}
          </div>

          <div className="field field-full">
            <label htmlFor="edit-goal-course">Course (optional)</label>
            <select
              id="edit-goal-course"
              value={courseId ?? ''}
              onChange={(e) => setCourseId(e.target.value ? Number(e.target.value) : null)}
            >
              <option value="">None</option>
              {courseOptions.map((c) => (
                <option key={c.id} value={c.id}>{formatCourseOptionLabel(c)}</option>
              ))}
            </select>
          </div>

          <div className="field field-full">
            <label htmlFor="edit-goal-tiny">First 2-Minute Action (optional)</label>
            <input
              id="edit-goal-tiny"
              type="text"
              maxLength={160}
              placeholder="e.g. Review lecture 1 notes"
              value={tinyStep}
              onChange={(e) => { setTinyStep(e.target.value); setErrors({ ...errors, first_tiny_step: undefined }); }}
            />
            {errors.first_tiny_step && <span className="field-error" role="alert">{errors.first_tiny_step}</span>}
          </div>

          <p className="meta-sub field-full tabular-nums">
            Keeps your {group.doneCount}/{group.totalSessions} split session progress intact.
          </p>
      </form>
    </BottomSheet>
  );
}
