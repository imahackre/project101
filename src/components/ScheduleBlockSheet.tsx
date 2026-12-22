import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  BookOpen, Building2, Calendar, ChevronDown, ChevronUp, Dumbbell, FlaskConical, Home, MapPin, Users,
} from 'lucide-react';
import {
  addMinutesToHHMM, findOverlappingFixedBlocks, formatScheduleBlockTitle, OVERLAP_NOTICE,
  scheduleKindToBlockType, validateFixedBlockDraft,
  type FixedBlockDraft, type FixedBlockValidationErrors, type SaveFixedBlockResult,
  type SaveFixedBlocksBatchResult, type ScheduleKind,
} from '../db/fixedBlocks';
import type { BinaryFlag, DayOfWeek, FixedBlock, LocationTag } from '../db/types';
import { formatTimeRange12h } from '../engine/time';
import { BottomSheet } from './BottomSheet';

export const SCHEDULE_DAY_META: readonly { value: DayOfWeek; short: string; tiny: string; full: string }[] = [
  { value: 0, short: 'Mon', tiny: 'M', full: 'Monday' },
  { value: 1, short: 'Tue', tiny: 'T', full: 'Tuesday' },
  { value: 2, short: 'Wed', tiny: 'W', full: 'Wednesday' },
  { value: 3, short: 'Thu', tiny: 'Th', full: 'Thursday' },
  { value: 4, short: 'Fri', tiny: 'F', full: 'Friday' },
  { value: 5, short: 'Sat', tiny: 'S', full: 'Saturday' },
  { value: 6, short: 'Sun', tiny: 'Su', full: 'Sunday' },
];

const REPEAT_SHORTCUTS: readonly { id: string; label: string; days: readonly DayOfWeek[] }[] = [
  { id: 'mwf', label: 'MWF', days: [0, 2, 4] },
  { id: 'tth', label: 'TTh', days: [1, 3] },
  { id: 'weekdays', label: 'Mon–Fri', days: [0, 1, 2, 3, 4] },
];

const LENGTH_OPTIONS = [
  { minutes: 60, label: '1h' },
  { minutes: 90, label: '1.5h' },
  { minutes: 120, label: '2h' },
  { minutes: 180, label: '3h' },
] as const;

const OTHER_SUBKINDS: readonly { value: Extract<ScheduleKind, 'workout' | 'org' | 'personal'>; label: string; icon: ReactNode }[] = [
  { value: 'workout', label: 'Workout', icon: <Dumbbell size={15} aria-hidden="true" className="shrink-0" /> },
  { value: 'org', label: 'Org', icon: <Users size={15} aria-hidden="true" className="shrink-0" /> },
  { value: 'personal', label: 'Personal', icon: <Calendar size={15} aria-hidden="true" className="shrink-0" /> },
];

const LOCATION_OPTIONS: readonly { value: LocationTag; label: string; icon: ReactNode }[] = [
  { value: 'campus', label: 'Campus', icon: <Building2 size={15} aria-hidden="true" className="shrink-0" /> },
  { value: 'home', label: 'Home', icon: <Home size={15} aria-hidden="true" className="shrink-0" /> },
  { value: 'other', label: 'Other', icon: <MapPin size={15} aria-hidden="true" className="shrink-0" /> },
];

function inferKindFromBlock(block: FixedBlock): ScheduleKind {
  if (block.block_type === 'class') {
    return /\b(laboratory|lab)\b/i.test(block.title) ? 'laboratory' : 'lecture';
  }
  return block.block_type;
}

function diffMinutes(startTime: string, endTime: string): number | null {
  const s = /^(\d{2}):(\d{2})$/.exec(startTime);
  const e = /^(\d{2}):(\d{2})$/.exec(endTime);
  if (!s || !e) return null;
  const total = (Number(e[1]) * 60 + Number(e[2])) - (Number(s[1]) * 60 + Number(s[2]));
  return total > 0 ? total : null;
}

function sameDaySet(a: readonly DayOfWeek[], b: readonly DayOfWeek[]): boolean {
  if (a.length !== b.length) return false;
  const setA = new Set(a);
  return b.every((d) => setA.has(d));
}

function defaultDurationForKind(kind: ScheduleKind): number {
  if (kind === 'laboratory') return 120;
  if (kind === 'lecture') return 90;
  return 60;
}

function defaultLocationForKind(kind: ScheduleKind): LocationTag {
  return kind === 'personal' ? 'home' : 'campus';
}

function placeholderForKind(kind: ScheduleKind): string {
  if (kind === 'lecture') return 'e.g. CS215 or Calculus II';
  if (kind === 'laboratory') return 'e.g. CHEM 101 or Physics';
  if (kind === 'workout') return 'e.g. Campus Gym';
  if (kind === 'org') return 'e.g. Robotics Club';
  return 'e.g. Family dinner';
}

function locationLabel(loc: LocationTag): string {
  if (loc === 'campus') return 'Campus';
  if (loc === 'home') return 'Home';
  return 'Other';
}

interface ScheduleBlockSheetProps {
  mode: 'add' | 'edit';
  initialBlock?: FixedBlock;
  existingBlocks: readonly FixedBlock[];
  onSaveSingle: (draft: FixedBlockDraft, editingId?: number) => Promise<SaveFixedBlockResult>;
  onSaveBatch: (draft: Omit<FixedBlockDraft, 'day_of_week'>, days: readonly DayOfWeek[]) => Promise<SaveFixedBlocksBatchResult>;
  onComplete: (message: string) => void;
  onClose: () => void;
}

export function ScheduleBlockSheet({
  mode, initialBlock, existingBlocks, onSaveSingle, onSaveBatch, onComplete, onClose,
}: ScheduleBlockSheetProps) {
  const isEdit = mode === 'edit' && initialBlock !== undefined;
  const initialKind: ScheduleKind = isEdit ? inferKindFromBlock(initialBlock) : 'lecture';

  const [kind, setKind] = useState<ScheduleKind>(initialKind);
  const [title, setTitle] = useState(isEdit ? initialBlock.title : '');
  const [selectedDays, setSelectedDays] = useState<DayOfWeek[]>(isEdit ? [initialBlock.day_of_week] : [0]);
  const [startTime, setStartTime] = useState(isEdit ? initialBlock.start_time : '10:00');
  const [endTime, setEndTime] = useState(isEdit ? initialBlock.end_time : '11:30');
  const [locationTag, setLocationTag] = useState<LocationTag>(isEdit ? initialBlock.location_tag : 'campus');
  const [showMoreOptions, setShowMoreOptions] = useState(isEdit);
  const [errors, setErrors] = useState<FixedBlockValidationErrors & { days?: string }>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const activeCategory: 'lecture' | 'laboratory' | 'other' =
    kind === 'lecture' ? 'lecture' : kind === 'laboratory' ? 'laboratory' : 'other';

  const resolvedTitle = useMemo(
    () => (isEdit ? title.trim() : formatScheduleBlockTitle(title, kind)),
    [isEdit, title, kind],
  );

  const currentLength = useMemo(() => diffMinutes(startTime, endTime), [startTime, endTime]);

  const liveOverlaps = useMemo(() => {
    if (title.trim().length === 0) return [];
    const hits: FixedBlock[] = [];
    for (const day of selectedDays) {
      hits.push(...findOverlappingFixedBlocks(
        { day_of_week: day, start_time: startTime, end_time: endTime },
        existingBlocks,
        isEdit ? initialBlock.id : undefined,
      ));
    }
    return hits;
  }, [title, selectedDays, startTime, endTime, existingBlocks, isEdit, initialBlock]);

  function selectKind(nextKind: ScheduleKind) {
    setKind(nextKind);
    if (!isEdit) {
      setLocationTag(defaultLocationForKind(nextKind));
      setEndTime(addMinutesToHHMM(startTime, defaultDurationForKind(nextKind)));
    }
  }

  function handleStartChange(nextStart: string) {
    setStartTime(nextStart);
    const keepDuration = currentLength ?? defaultDurationForKind(kind);
    if (/^\d{2}:\d{2}$/.test(nextStart)) {
      setEndTime(addMinutesToHHMM(nextStart, keepDuration));
    }
    setErrors((prev) => ({ ...prev, start_time: undefined, end_time: undefined }));
  }

  function handleLengthPick(minutes: number) {
    setEndTime(addMinutesToHHMM(startTime, minutes));
    setErrors((prev) => ({ ...prev, start_time: undefined, end_time: undefined }));
  }

  function toggleDay(day: DayOfWeek) {
    setErrors((prev) => ({ ...prev, days: undefined }));
    if (isEdit) {
      setSelectedDays([day]);
      return;
    }
    setSelectedDays((prev) => {
      if (prev.includes(day)) {
        return prev.length === 1 ? prev : prev.filter((d) => d !== day);
      }
      return [...prev, day].sort((a, b) => a - b);
    });
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const primaryDay: DayOfWeek = selectedDays[0] ?? 0;
    const blockType = scheduleKindToBlockType(kind);
    const nextErrors: FixedBlockValidationErrors & { days?: string } = validateFixedBlockDraft({
      title: resolvedTitle,
      block_type: blockType,
      day_of_week: primaryDay,
      start_time: startTime,
      end_time: endTime,
      location_tag: locationTag,
      is_active: isEdit ? initialBlock.is_active : (1 as BinaryFlag),
    });
    if (selectedDays.length === 0) nextErrors.days = 'Pick at least one day';
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setSaving(true);
    try {
      if (isEdit) {
        const res = await onSaveSingle(
          {
            course_id: initialBlock.course_id,
            title: resolvedTitle,
            block_type: blockType,
            day_of_week: primaryDay,
            start_time: startTime,
            end_time: endTime,
            location_tag: locationTag,
            is_active: initialBlock.is_active,
          },
          initialBlock.id,
        );
        onComplete(res.overlapNotice ?? `Updated "${resolvedTitle}".`);
      } else {
        const res = await onSaveBatch(
          {
            title: resolvedTitle,
            block_type: blockType,
            start_time: startTime,
            end_time: endTime,
            location_tag: locationTag,
            is_active: 1,
          },
          selectedDays,
        );
        const daySummary = selectedDays.map((d) => SCHEDULE_DAY_META[d]?.short ?? '').join(', ');
        onComplete(
          res.overlapNotice
            ?? (res.records.length > 1
              ? `Added "${resolvedTitle}" to ${res.records.length} days (${daySummary}).`
              : `Added "${resolvedTitle}" on ${daySummary}.`),
        );
      }
    } finally {
      setSaving(false);
    }
  }

  const showAutoSuffixPreview = !isEdit && title.trim().length > 0 && resolvedTitle !== title.trim();
  const sheetTitle = isEdit ? `Edit "${initialBlock.title}"` : 'Add to schedule';

  return (
    <BottomSheet
      ariaLabel={sheetTitle}
      title={sheetTitle}
      dismissible={!saving}
      onClose={onClose}
      confirmAction={{
        formId: 'schedule-block-form',
        disabled: saving,
        ariaLabel: isEdit ? 'Save schedule changes' : 'Add to schedule',
      }}
    >
      <form id="schedule-block-form" className="schedule-form" noValidate onSubmit={(e) => { void handleSubmit(e); }}>
          {/* Step 1: 1-tap Lecture / Lab / Other */}
          <div className="segmented cols-3" role="group" aria-label="Schedule category">
            <button
              type="button"
              className={`seg-btn seg-btn-icon${activeCategory === 'lecture' ? ' active' : ''}`}
              aria-pressed={activeCategory === 'lecture'}
              onClick={() => selectKind('lecture')}
            >
              <BookOpen size={15} aria-hidden="true" className="shrink-0" />
              <span>Lecture</span>
            </button>
            <button
              type="button"
              className={`seg-btn seg-btn-icon${activeCategory === 'laboratory' ? ' active' : ''}`}
              aria-pressed={activeCategory === 'laboratory'}
              onClick={() => selectKind('laboratory')}
            >
              <FlaskConical size={15} aria-hidden="true" className="shrink-0" />
              <span>Lab</span>
            </button>
            <button
              type="button"
              className={`seg-btn${activeCategory === 'other' ? ' active' : ''}`}
              aria-pressed={activeCategory === 'other'}
              onClick={() => selectKind(activeCategory === 'other' ? kind : 'workout')}
            >
              Other
            </button>
          </div>

          {activeCategory === 'other' && (
            <div className="tactile-choice-grid" role="group" aria-label="Routine type">
              {OTHER_SUBKINDS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`choice-btn${kind === opt.value ? ' active' : ''}`}
                  aria-pressed={kind === opt.value}
                  onClick={() => selectKind(opt.value)}
                >
                  {opt.icon}
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          )}

          {/* Step 2: Name */}
          <div className="field">
            <label htmlFor="sb-title">
              {activeCategory === 'other' ? 'Title' : 'Class name'}
            </label>
            <input
              id="sb-title"
              type="text"
              maxLength={120}
              autoFocus
              placeholder={placeholderForKind(kind)}
              value={title}
              onChange={(e) => { setTitle(e.target.value); setErrors((prev) => ({ ...prev, title: undefined })); }}
            />
            {showAutoSuffixPreview && (
              <span className="meta-sub">
                Saves as <strong>{resolvedTitle}</strong>
              </span>
            )}
            {errors.title && <span className="field-error" role="alert">{errors.title}</span>}
          </div>

          {/* Step 3: Days + inline repeat shortcuts */}
          <div className="checkin-group">
            <div className="schedule-subhead-row">
              <span className="section-label">{isEdit ? 'Day' : 'Days'}</span>
              {!isEdit && (
                <div className="inline-shortcut-row" role="group" aria-label="Repeat shortcuts">
                  {REPEAT_SHORTCUTS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      className={`inline-shortcut-btn${sameDaySet(selectedDays, preset.days) ? ' active' : ''}`}
                      aria-pressed={sameDaySet(selectedDays, preset.days)}
                      onClick={() => { setSelectedDays([...preset.days]); setErrors((prev) => ({ ...prev, days: undefined })); }}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="day-picker-grid" role="group" aria-label="Days of the week">
              {SCHEDULE_DAY_META.map((day) => {
                const isSelected = selectedDays.includes(day.value);
                return (
                  <button
                    key={day.short}
                    type="button"
                    className={`choice-btn day-toggle-btn${isSelected ? ' active' : ''}`}
                    aria-label={day.full}
                    aria-pressed={isSelected}
                    onClick={() => toggleDay(day.value)}
                  >
                    {day.tiny}
                  </button>
                );
              })}
            </div>
            {errors.days && <span className="field-error" role="alert">{errors.days}</span>}
          </div>

          {/* Step 4: Start time + 1-tap Length */}
          <div className="checkin-group">
            <div className="schedule-subhead-row">
              <label htmlFor="sb-start" className="section-label">Time</label>
              <span className="schedule-repeat-meta tabular-nums">
                {formatTimeRange12h(startTime, endTime, ' – ')}
              </span>
            </div>
            <div className="time-quick-row">
              <div className="field time-start-field">
                <input
                  id="sb-start"
                  type="time"
                  aria-label="Start time"
                  value={startTime}
                  onChange={(e) => handleStartChange(e.target.value)}
                />
              </div>
              <div className="length-chip-grid" role="group" aria-label="Class length">
                {LENGTH_OPTIONS.map((opt) => (
                  <button
                    key={opt.minutes}
                    type="button"
                    className={`preset-pill-btn tabular-nums${currentLength === opt.minutes ? ' active' : ''}`}
                    aria-pressed={currentLength === opt.minutes}
                    onClick={() => handleLengthPick(opt.minutes)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            {errors.start_time && <span className="field-error" role="alert">{errors.start_time}</span>}
            {errors.end_time && <span className="field-error" role="alert">{errors.end_time}</span>}
          </div>

          {/* Progressive disclosure: End time + Location */}
          <div>
            <button
              type="button"
              className="disclosure-link-btn"
              aria-expanded={showMoreOptions}
              onClick={() => setShowMoreOptions((prev) => !prev)}
            >
              <span>
                {showMoreOptions
                  ? 'Hide extra options'
                  : `More options (${locationLabel(locationTag)} · custom end time)`}
              </span>
              {showMoreOptions ? <ChevronUp size={15} aria-hidden="true" /> : <ChevronDown size={15} aria-hidden="true" />}
            </button>

            {showMoreOptions && (
              <div className="more-options-panel">
                <div className="field">
                  <label htmlFor="sb-end">Custom end time</label>
                  <input
                    id="sb-end"
                    type="time"
                    value={endTime}
                    onChange={(e) => {
                      setEndTime(e.target.value);
                      setErrors((prev) => ({ ...prev, end_time: undefined }));
                    }}
                  />
                </div>
                <div className="checkin-group">
                  <span className="section-label">Location</span>
                  <div className="tactile-choice-grid" role="group" aria-label="Block location">
                    {LOCATION_OPTIONS.map((loc) => (
                      <button
                        key={loc.value}
                        type="button"
                        className={`choice-btn${locationTag === loc.value ? ' active' : ''}`}
                        aria-pressed={locationTag === loc.value}
                        onClick={() => setLocationTag(loc.value)}
                      >
                        {loc.icon}
                        <span>{loc.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {liveOverlaps.length > 0 && <p className="notice" role="status">{OVERLAP_NOTICE}</p>}

      </form>
    </BottomSheet>
  );
}
