import type { Course, Task } from '../db/types';
import { toLocalParts } from '../engine/time';

interface SnoozedBacklogProps {
  id?: string;
  tasks: readonly Task[];
  coursesById: ReadonlyMap<number, Course>;
  timeZone: string;
  busyTaskId: number | null;
  onUnsnooze: (taskId: number) => void;
}

export function SnoozedBacklog({ id, tasks, coursesById, timeZone, busyTaskId, onUnsnooze }: SnoozedBacklogProps) {
  if (tasks.length === 0) return null;
  return (
    <section id={id} className="status-card" aria-label="Snoozed tasks in Backlog">
      <h2>Backlog &middot; Snoozed ({tasks.length})</h2>
      <div className="day-group">
        {tasks.map((task) => {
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
    </section>
  );
}
