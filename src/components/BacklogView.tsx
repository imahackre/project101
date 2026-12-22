import type { Course, Task } from '../db/types';
import { toLocalParts } from '../engine/time';
import {
  BACKLOG_FILTERS, getBacklogEmptyCopy, type BacklogFilter, type BacklogPartitions,
} from '../engine/views';

const FILTER_LABELS: Record<BacklogFilter, string> = { open: 'Open', snoozed: 'Snoozed', done: 'Done' };

interface BacklogViewProps {
  partitions: BacklogPartitions;
  activeFilter: BacklogFilter;
  onChangeFilter: (filter: BacklogFilter) => void;
  coursesById: ReadonlyMap<number, Course>;
  timeZone: string;
  guardrailActive: boolean;
  busyTaskId: number | null;
  onStartTask: (task: Task) => void;
  onCompleteTask: (task: Task) => void;
  onPushDeadline: (task: Task) => void;
  onUnsnooze: (taskId: number) => void;
  onOpenCapture: () => void;
}

export function BacklogView({
  partitions, activeFilter, onChangeFilter, coursesById, timeZone,
  guardrailActive, busyTaskId, onStartTask, onCompleteTask, onPushDeadline, onUnsnooze, onOpenCapture,
}: BacklogViewProps) {
  const items = partitions[activeFilter];
  const empty = getBacklogEmptyCopy(activeFilter);

  return (
    <section className="status-card" aria-label="Task Backlog">
      <div className="header-row">
        <h1>Backlog ({partitions.total})</h1>
      </div>
      <div className="backlog-tabs" role="tablist" aria-label="Backlog filter tabs">
        {BACKLOG_FILTERS.map((filter) => (
          <button
            key={filter}
            type="button"
            role="tab"
            aria-selected={activeFilter === filter}
            className={activeFilter === filter ? 'seg-btn active' : 'seg-btn'}
            onClick={() => onChangeFilter(filter)}
          >
            {FILTER_LABELS[filter]} ({partitions.counts[filter]})
          </button>
        ))}
      </div>
      {activeFilter === 'open' && guardrailActive && items.length > 0 && (
        <p className="block-meta" style={{ marginTop: '0.65rem' }}>
          Guardrail active - high-focus study is paused in Now, and you can still start any open task here.
        </p>
      )}
      <div role="tabpanel" aria-label={`${FILTER_LABELS[activeFilter]} tasks`}>
        {items.length === 0 ? (
          <div className="backlog-empty">
            <h3>{empty.heading}</h3>
            <p className="block-meta">{empty.message}</p>
            <div className="row-actions">
              <button type="button" className="btn-primary" onClick={onOpenCapture}>{empty.ctaLabel}</button>
            </div>
          </div>
        ) : (
          <div className="day-group backlog-group">
            {items.map((task) => {
              const course = task.course_id !== null ? coursesById.get(task.course_id) : undefined;
              const paused = activeFilter === 'open' && guardrailActive && task.domain === 'study' && task.energy_level === 'high';
              const dueLabel = task.due_at ? `Due ${toLocalParts(task.due_at, timeZone).date} ${toLocalParts(task.due_at, timeZone).time}` : null;
              const wakeLabel = task.snoozed_until ? `Snoozed until ${toLocalParts(task.snoozed_until, timeZone).time}` : 'Snoozed';
              const doneParts = task.completed_at ? toLocalParts(task.completed_at, timeZone) : null;
              return (
                <div key={task.id} className="block-item">
                  <div>
                    <strong>
                      {course && <span className="course-dot" style={{ backgroundColor: course.color_hex }} />}
                      {course ? `${course.code}: ` : ''}{task.title}
                    </strong>
                    {activeFilter === 'open' && (
                      <p className="block-meta">
                        {task.remaining_minutes}m &middot; {task.energy_level} energy &middot; {task.context_tag}
                        {dueLabel ? ` \u00b7 ${dueLabel}` : ''}{paused ? ' \u00b7 paused by guardrail' : ''}
                      </p>
                    )}
                    {activeFilter === 'snoozed' && (
                      <p className="block-meta">{wakeLabel} &middot; {task.remaining_minutes}m &middot; {task.context_tag}</p>
                    )}
                    {activeFilter === 'done' && (
                      <p className="block-meta">
                        {doneParts ? `Done ${doneParts.date} ${doneParts.time}` : 'Done'}
                        {' \u00b7 '}
                        {task.actual_minutes > 0 ? `${task.actual_minutes}m focused` : `${task.est_minutes}m est`}
                      </p>
                    )}
                  </div>
                  {activeFilter === 'open' && (
                    <div className="row-actions">
                      <button type="button" className="btn-primary" disabled={busyTaskId === task.id} onClick={() => onStartTask(task)}>
                        Start
                      </button>
                      <button type="button" className="btn-ghost" disabled={busyTaskId === task.id} onClick={() => onCompleteTask(task)}>
                        Done
                      </button>
                      <button type="button" className="btn-ghost" disabled={busyTaskId === task.id} onClick={() => onPushDeadline(task)}>
                        Deadline Pushed
                      </button>
                    </div>
                  )}
                  {activeFilter === 'snoozed' && (
                    <button type="button" className="btn-ghost" disabled={busyTaskId === task.id} onClick={() => onUnsnooze(task.id)}>
                      Unsnooze
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
