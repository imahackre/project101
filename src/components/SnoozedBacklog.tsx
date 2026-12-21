import type { Course, Task } from '../db/types';
import { toLocalParts } from '../engine/time';

interface SnoozedBacklogProps {
  id?: string;
  openTasks: readonly Task[];
  snoozedTasks: readonly Task[];
  coursesById: ReadonlyMap<number, Course>;
  timeZone: string;
  guardrailActive: boolean;
  openExpanded: boolean;
  busyTaskId: number | null;
  onToggleOpen: () => void;
  onStartTask: (task: Task) => void;
  onUnsnooze: (taskId: number) => void;
}

export function SnoozedBacklog({
  id, openTasks, snoozedTasks, coursesById, timeZone, guardrailActive,
  openExpanded, busyTaskId, onToggleOpen, onStartTask, onUnsnooze,
}: SnoozedBacklogProps) {
  const totalCount = openTasks.length + snoozedTasks.length;
  if (totalCount === 0) return null;
  return (
    <section id={id} className="status-card" aria-label="Task Backlog">
      <div className="header-row">
        <h2>Backlog ({totalCount})</h2>
        {openTasks.length > 0 && (
          <button type="button" className="btn-ghost" aria-expanded={openExpanded} onClick={onToggleOpen}>
            {openExpanded ? 'Hide open tasks' : `Show open tasks (${openTasks.length})`}
          </button>
        )}
      </div>
      {guardrailActive && openTasks.length > 0 && (
        <p className="block-meta">
          Guardrail active - high-focus study is paused in Now, and you can still start any open task here.
        </p>
      )}
      {openExpanded && openTasks.length > 0 && (
        <div className="day-group backlog-group">
          <h3>Open tasks ({openTasks.length})</h3>
          {openTasks.map((task) => {
            const course = task.course_id !== null ? coursesById.get(task.course_id) : undefined;
            const paused = guardrailActive && task.domain === 'study' && task.energy_level === 'high';
            return (
              <div key={task.id} className="block-item">
                <div>
                  <strong>
                    {course && <span className="course-dot" style={{ backgroundColor: course.color_hex }} />}
                    {course ? `${course.code}: ` : ''}{task.title}
                  </strong>
                  <p className="block-meta">
                    {task.remaining_minutes}m &middot; {task.energy_level} energy &middot; {task.context_tag}
                    {paused ? ' \u00b7 paused by guardrail' : ''}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-primary"
                  disabled={busyTaskId === task.id}
                  onClick={() => onStartTask(task)}
                >
                  Start
                </button>
              </div>
            );
          })}
        </div>
      )}
      {snoozedTasks.length > 0 && (
        <div className="day-group backlog-group">
          <h3>Snoozed ({snoozedTasks.length})</h3>
          {snoozedTasks.map((task) => {
            const course = task.course_id !== null ? coursesById.get(task.course_id) : undefined;
            const wakeLabel = task.snoozed_until ? `Snoozed until ${toLocalParts(task.snoozed_until, timeZone).time}` : 'Snoozed';
            return (
              <div key={task.id} className="block-item">
                <div>
                  <strong>
                    {course && <span className="course-dot" style={{ backgroundColor: course.color_hex }} />}
                    {course ? `${course.code}: ` : ''}{task.title}
                  </strong>
                  <p className="block-meta">
                    {wakeLabel} &middot; {task.remaining_minutes}m &middot; {task.context_tag}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-ghost"
                  disabled={busyTaskId === task.id}
                  onClick={() => onUnsnooze(task.id)}
                >
                  Unsnooze
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
