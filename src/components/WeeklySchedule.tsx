import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, MoreHorizontal, PauseCircle, Pencil, PlayCircle, Plus, Trash2, X } from 'lucide-react';
import type {
  FixedBlockDraft, SaveFixedBlockResult, SaveFixedBlocksBatchResult,
} from '../db/fixedBlocks';
import type { BinaryFlag, DayOfWeek, FixedBlock } from '../db/types';
import { formatTimeRange12h } from '../engine/time';
import { buildWeeklyScheduleView, type ScheduleVisibility } from '../engine/views';
import { BottomSheet } from './BottomSheet';
import { SCHEDULE_DAY_META, ScheduleBlockSheet } from './ScheduleBlockSheet';

function formatBlockKindLabel(block: FixedBlock): string {
  if (block.block_type === 'class') {
    if (/\b(laboratory|lab)\b/i.test(block.title)) return 'Laboratory';
    if (/\b(lecture|lec)\b/i.test(block.title)) return 'Lecture';
    return 'Class';
  }
  if (block.block_type === 'org') return 'Org';
  return block.block_type.charAt(0).toUpperCase() + block.block_type.slice(1);
}

function formatLocationLabel(loc: FixedBlock['location_tag']): string {
  if (loc === 'campus') return 'Campus';
  if (loc === 'home') return 'Home';
  return 'Other';
}

interface WeeklyScheduleProps {
  blocks: readonly FixedBlock[];
  onSave: (draft: FixedBlockDraft, editingId?: number) => Promise<SaveFixedBlockResult>;
  onSaveBatch: (draft: Omit<FixedBlockDraft, 'day_of_week'>, days: readonly DayOfWeek[]) => Promise<SaveFixedBlocksBatchResult>;
  onToggleActive: (id: number, isActive: BinaryFlag) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}

export function WeeklySchedule({ blocks, onSave, onSaveBatch, onToggleActive, onDelete }: WeeklyScheduleProps) {
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [editingBlock, setEditingBlock] = useState<FixedBlock | null>(null);
  const [pauseConfirmBlock, setPauseConfirmBlock] = useState<FixedBlock | null>(null);
  const [deleteConfirmBlock, setDeleteConfirmBlock] = useState<FixedBlock | null>(null);
  const [openMenuBlockId, setOpenMenuBlockId] = useState<number | null>(null);
  const [menuOpenUpward, setMenuOpenUpward] = useState(false);
  const openMenuAnchorRef = useRef<HTMLDivElement | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [visibility, setVisibility] = useState<ScheduleVisibility>('active');
  const [dayFilter, setDayFilter] = useState<DayOfWeek | 'all'>('all');

  const scheduleView = useMemo(() => buildWeeklyScheduleView(blocks, visibility), [blocks, visibility]);

  const filteredGroups = useMemo(() => {
    if (dayFilter === 'all') return scheduleView.groups;
    return scheduleView.groups.filter((g) => g.dayOfWeek === dayFilter);
  }, [scheduleView.groups, dayFilter]);

  useEffect(() => {
    if (openMenuBlockId === null) return;
    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node | null;
      if (openMenuAnchorRef.current && target && openMenuAnchorRef.current.contains(target)) {
        return;
      }
      setOpenMenuBlockId(null);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setOpenMenuBlockId(null);
      }
    }
    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenuBlockId]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      if (deleteConfirmBlock) {
        event.stopPropagation();
        setDeleteConfirmBlock(null);
      } else if (pauseConfirmBlock) {
        event.stopPropagation();
        setPauseConfirmBlock(null);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [deleteConfirmBlock, pauseConfirmBlock]);

  async function handleConfirmPause() {
    if (!pauseConfirmBlock) return;
    const target = pauseConfirmBlock;
    setBusyId(target.id);
    try {
      await onToggleActive(target.id, 0);
      setPauseConfirmBlock(null);
      setNotice(`Paused "${target.title}". Switch to All to resume it anytime.`);
    } finally {
      setBusyId(null);
    }
  }

  async function handleResumeBlock(block: FixedBlock) {
    setBusyId(block.id);
    try {
      await onToggleActive(block.id, 1);
      setNotice(`Resumed "${block.title}" — ${SCHEDULE_DAY_META[block.day_of_week]?.short ?? ''} ${formatTimeRange12h(block.start_time, block.end_time)} is scheduled again.`);
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteConfirmBlock) return;
    const target = deleteConfirmBlock;
    setBusyId(target.id);
    try {
      await onDelete(target.id);
      setDeleteConfirmBlock(null);
      setNotice(`Deleted "${target.title}" from your weekly schedule.`);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="schedule-stack">
      <section className="surface-card schedule-list-card" aria-label="Weekly schedule">
        <div className="schedule-top-header">
          <div>
            <h2>Weekly schedule</h2>
            <p className="meta-sub tabular-nums">
              {scheduleView.activeCount} active{scheduleView.pausedCount > 0 ? ` · ${scheduleView.pausedCount} paused` : ''}
            </p>
          </div>
          <button
            type="button"
            className="btn-primary btn-compact"
            onClick={() => { setNotice(null); setAddSheetOpen(true); }}
          >
            <Plus size={17} aria-hidden="true" />
            <span>Add class</span>
          </button>
        </div>

        {notice && (
          <div className="notice notice-row schedule-notice" role="status">
            <span>{notice}</span>
            <button
              type="button"
              className="btn-ghost btn-icon"
              aria-label="Dismiss schedule notice"
              onClick={() => setNotice(null)}
            >
              <X size={15} aria-hidden="true" />
            </button>
          </div>
        )}

        {blocks.length === 0 ? (
          <div className="empty-state-box">
            <p className="meta-sub">
              No classes or routines added yet. Add your lectures, labs, or weekly blocks in a few taps so Raquo finds your real free gaps.
            </p>
            <button
              type="button"
              className="btn-primary"
              onClick={() => { setNotice(null); setAddSheetOpen(true); }}
            >
              <Plus size={17} aria-hidden="true" />
              <span>Add your first class</span>
            </button>
          </div>
        ) : (
          <>
            {scheduleView.pausedCount > 0 && (
              <div className="segmented schedule-visibility-toggle" role="group" aria-label="Schedule block visibility">
                <button
                  type="button"
                  className={visibility === 'active' ? 'seg-btn active tabular-nums' : 'seg-btn tabular-nums'}
                  onClick={() => setVisibility('active')}
                >
                  Active ({scheduleView.activeCount})
                </button>
                <button
                  type="button"
                  className={visibility === 'all' ? 'seg-btn active tabular-nums' : 'seg-btn tabular-nums'}
                  onClick={() => setVisibility('all')}
                >
                  All ({scheduleView.totalCount})
                </button>
              </div>
            )}

            {scheduleView.groups.length > 1 && (
              <div className="day-filter-strip" role="group" aria-label="Filter schedule by day">
                <button
                  type="button"
                  className={`preset-pill-btn${dayFilter === 'all' ? ' active' : ''}`}
                  aria-pressed={dayFilter === 'all'}
                  onClick={() => setDayFilter('all')}
                >
                  All days
                </button>
                {scheduleView.groups.map((group) => (
                  <button
                    key={group.dayOfWeek}
                    type="button"
                    className={`preset-pill-btn${dayFilter === group.dayOfWeek ? ' active' : ''}`}
                    aria-pressed={dayFilter === group.dayOfWeek}
                    onClick={() => setDayFilter(group.dayOfWeek)}
                  >
                    {SCHEDULE_DAY_META[group.dayOfWeek]?.short ?? group.label}
                  </button>
                ))}
              </div>
            )}

            <div className="day-list">
              {filteredGroups.length === 0 ? (
                <p className="meta-sub">
                  {visibility === 'active' && scheduleView.pausedCount > 0
                    ? 'All saved blocks are paused right now. Switch to All to resume one.'
                    : 'No blocks match this day filter.'}
                </p>
              ) : filteredGroups.map((group) => (
                <div key={group.label} className="day-group">
                  <h3>{group.label}</h3>
                  <div className="list-stack list-stack-flush">
                    {group.blocks.map((b) => {
                      const isMenuOpen = openMenuBlockId === b.id;
                      const isBusy = busyId === b.id;
                      return (
                        <div key={b.id} className={`list-row schedule-block-row${b.is_active === 0 ? ' inactive' : ''}`}>
                          <div className="list-row-main min-w-0 flex-1">
                            <div className="list-row-title">{b.title}</div>
                            <p className="meta-sub tabular-nums">
                              {formatTimeRange12h(b.start_time, b.end_time)} &middot; {formatBlockKindLabel(b)} &middot; {formatLocationLabel(b.location_tag)}
                              {b.is_active === 0 && (
                                <>
                                  {' '}&middot; <span className="kicker-accent-amber">Paused (counted as free time)</span>
                                </>
                              )}
                            </p>
                          </div>
                          <div
                            className="backlog-menu-anchor"
                            ref={isMenuOpen ? openMenuAnchorRef : undefined}
                          >
                            <button
                              type="button"
                              className={`backlog-more-btn${isMenuOpen ? ' active' : ''}`}
                              disabled={isBusy}
                              aria-label={`More actions for ${b.title}`}
                              aria-haspopup="menu"
                              aria-expanded={isMenuOpen}
                              title="Pause, edit, or delete"
                              onClick={(event) => {
                                if (openMenuBlockId === b.id) {
                                  setOpenMenuBlockId(null);
                                  return;
                                }
                                const rect = event.currentTarget.getBoundingClientRect();
                                setMenuOpenUpward(window.innerHeight - rect.bottom < 235);
                                setOpenMenuBlockId(b.id);
                              }}
                            >
                              <MoreHorizontal size={16} aria-hidden="true" />
                            </button>

                            {isMenuOpen && (
                              <div
                                className={`backlog-item-menu${menuOpenUpward ? ' open-upward' : ''}`}
                                role="menu"
                                aria-label={`Actions for ${b.title}`}
                              >
                                {b.is_active === 1 ? (
                                  <button
                                    type="button"
                                    role="menuitem"
                                    className="backlog-menu-option"
                                    disabled={isBusy}
                                    onClick={() => {
                                      setOpenMenuBlockId(null);
                                      setPauseConfirmBlock(b);
                                    }}
                                  >
                                    <PauseCircle size={15} aria-hidden="true" />
                                    <span>Pause</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    role="menuitem"
                                    className="backlog-menu-option"
                                    disabled={isBusy}
                                    onClick={() => {
                                      setOpenMenuBlockId(null);
                                      void handleResumeBlock(b);
                                    }}
                                  >
                                    <PlayCircle size={15} aria-hidden="true" />
                                    <span>Resume</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  role="menuitem"
                                  className="backlog-menu-option"
                                  disabled={isBusy}
                                  onClick={() => {
                                    setOpenMenuBlockId(null);
                                    setNotice(null);
                                    setEditingBlock(b);
                                  }}
                                >
                                  <Pencil size={15} aria-hidden="true" />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  role="menuitem"
                                  className="backlog-menu-option danger"
                                  disabled={isBusy}
                                  onClick={() => {
                                    setOpenMenuBlockId(null);
                                    setDeleteConfirmBlock(b);
                                  }}
                                >
                                  <Trash2 size={15} aria-hidden="true" />
                                  <span>Delete</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      {addSheetOpen && (
        <ScheduleBlockSheet
          mode="add"
          existingBlocks={blocks}
          onSaveSingle={onSave}
          onSaveBatch={onSaveBatch}
          onComplete={(msg) => { setAddSheetOpen(false); setNotice(msg); }}
          onClose={() => setAddSheetOpen(false)}
        />
      )}

      {editingBlock && (
        <ScheduleBlockSheet
          key={editingBlock.id}
          mode="edit"
          initialBlock={editingBlock}
          existingBlocks={blocks}
          onSaveSingle={onSave}
          onSaveBatch={onSaveBatch}
          onComplete={(msg) => { setEditingBlock(null); setNotice(msg); }}
          onClose={() => setEditingBlock(null)}
        />
      )}

      {pauseConfirmBlock && (
        <BottomSheet
          ariaLabel={`Pause ${pauseConfirmBlock.title}`}
          panelClassName="confirm-sheet"
          dismissible={busyId !== pauseConfirmBlock.id}
          onClose={() => setPauseConfirmBlock(null)}
        >
          <div className="confirm-header">
            <PauseCircle size={22} className="confirm-icon-amber shrink-0" aria-hidden="true" />
            <h2>Pause &ldquo;{pauseConfirmBlock.title}&rdquo;?</h2>
          </div>
          <p>
            Pausing keeps this class saved in your schedule, but Raquo will treat{' '}
            <strong className="tabular-nums">
              {SCHEDULE_DAY_META[pauseConfirmBlock.day_of_week]?.full ?? ''} {formatTimeRange12h(pauseConfirmBlock.start_time, pauseConfirmBlock.end_time)}
            </strong>{' '}
            as open free time until you resume it.
          </p>
          <div className="row-actions">
            <button
              type="button"
              className="btn-caution flex-1"
              disabled={busyId === pauseConfirmBlock.id}
              onClick={() => { void handleConfirmPause(); }}
            >
              <PauseCircle size={16} aria-hidden="true" />
              <span>Pause block</span>
            </button>
            <button
              type="button"
              className="btn-ghost"
              disabled={busyId === pauseConfirmBlock.id}
              onClick={() => setPauseConfirmBlock(null)}
            >
              Keep active
            </button>
          </div>
        </BottomSheet>
      )}

      {deleteConfirmBlock && (
        <BottomSheet
          ariaLabel={`Delete ${deleteConfirmBlock.title}`}
          panelClassName="confirm-sheet"
          dismissible={busyId !== deleteConfirmBlock.id}
          onClose={() => setDeleteConfirmBlock(null)}
        >
          <div className="confirm-header">
            <AlertTriangle size={22} className="confirm-icon-amber shrink-0" aria-hidden="true" />
            <h2>Delete &ldquo;{deleteConfirmBlock.title}&rdquo;?</h2>
          </div>
          <p>
            This permanently removes{' '}
            <strong className="tabular-nums">
              {SCHEDULE_DAY_META[deleteConfirmBlock.day_of_week]?.full ?? ''} {formatTimeRange12h(deleteConfirmBlock.start_time, deleteConfirmBlock.end_time)}
            </strong>{' '}
            from your weekly schedule and recalculates your free study gaps. This cannot be undone.
          </p>
          <div className="row-actions">
            <button
              type="button"
              className="btn-caution flex-1"
              disabled={busyId === deleteConfirmBlock.id}
              onClick={() => { void handleConfirmDelete(); }}
            >
              <Trash2 size={16} aria-hidden="true" />
              <span>Delete block</span>
            </button>
            <button
              type="button"
              className="btn-ghost"
              disabled={busyId === deleteConfirmBlock.id}
              onClick={() => setDeleteConfirmBlock(null)}
            >
              Keep it
            </button>
          </div>
        </BottomSheet>
      )}
    </div>
  );
}
