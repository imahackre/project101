import { useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, CalendarPlus, CheckCircle2, ChevronUp } from 'lucide-react';
import { validateOnboardingContext, type OnboardingContextInput } from '../db/onboarding';
import type { LocationTag } from '../db/types';
import { RaquoBrandMark, RaquoMascot } from './RaquoMascot';

const LOCATIONS: readonly LocationTag[] = ['campus', 'home', 'other'];

interface OnboardingContextStepProps {
  sleepSummary: string;
  onComplete: (input: Pick<OnboardingContextInput, 'nextClass' | 'tasks'>) => Promise<void>;
  onBack: () => void;
}

export function OnboardingContextStep({ sleepSummary, onComplete, onBack }: OnboardingContextStepProps) {
  const [showClass, setShowClass] = useState(false);
  const [classTitle, setClassTitle] = useState('');
  const [classStart, setClassStart] = useState('10:00');
  const [classEnd, setClassEnd] = useState('11:30');
  const [classLocation, setClassLocation] = useState<LocationTag>('campus');
  const [task1, setTask1] = useState('');
  const [task2, setTask2] = useState('');
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const nextClass = showClass && classTitle.trim().length > 0
    ? { title: classTitle, start_time: classStart, end_time: classEnd, location_tag: classLocation }
    : null;
  const tasks = [{ title: task1 }, { title: task2 }];
  const errors = validateOnboardingContext({ nextClass, tasks });
  const hasErrors = Boolean(errors.nextClass || errors.tasks || errors.taskErrors);

  async function finish(payload: Pick<OnboardingContextInput, 'nextClass' | 'tasks'>) {
    setSaving(true);
    setSubmitError(null);
    try {
      await onComplete(payload);
    } catch (err: unknown) {
      setSubmitError(err instanceof RangeError ? err.message : 'Unable to finish setup');
    } finally {
      setSaving(false);
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (hasErrors) return;
    void finish({ nextClass, tasks });
  }

  return (
    <main className="onboarding-shell">
      <section className="surface-card flex flex-col gap-5" aria-label="Onboarding first context">
        <div className="progress-header">
          <div className="header-row">
            <div className="brand-lockup" aria-label="Raquo">
              <RaquoBrandMark size={32} />
              <span className="brand-wordmark">Raquo</span>
            </div>
            <span className="deck-counter tabular-nums">Step 2 of 3</span>
          </div>
          <div
            className="progress-track"
            role="progressbar"
            aria-label="Onboarding progress"
            aria-valuenow={67}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="progress-fill" style={{ width: '67%' }} />
          </div>
          <ol className="onboarding-steps-list" aria-label="Onboarding progress">
            <li className="onboarding-step-item done">
              <CheckCircle2 size={15} aria-hidden="true" />
              <span>Sleep anchors</span>
            </li>
            <li className="onboarding-step-item active" aria-current="step">
              <span>2. First context</span>
            </li>
            <li className="onboarding-step-item">3. Live Now</li>
          </ol>

          <div className="onboarding-mascot-row">
            <RaquoMascot mood="curious" size="md" />
            <div className="companion-speech">
              <h1 style={{ fontSize: '1.35rem', marginBottom: '0.2rem' }}>Add what&apos;s on your mind</h1>
              <p className="companion-body">
                Sleep anchors saved ({sleepSummary}). Drop 1–2 real tasks or skip straight to your Now deck.
              </p>
            </div>
          </div>
        </div>

        <form className="form-grid" noValidate onSubmit={handleSubmit}>
          <div className="field field-full">
            <label htmlFor="onb-task-1">Task 1 (optional)</label>
            <input
              id="onb-task-1"
              type="text"
              maxLength={120}
              autoFocus
              placeholder="e.g. Read CS201 Chapter 4"
              value={task1}
              onChange={(e) => { setTask1(e.target.value); setSubmitError(null); }}
            />
            {errors.taskErrors?.[0] && <span className="field-error" role="alert">{errors.taskErrors[0]}</span>}
          </div>
          <div className="field field-full">
            <label htmlFor="onb-task-2">Task 2 (optional)</label>
            <input
              id="onb-task-2"
              type="text"
              maxLength={120}
              placeholder="e.g. Submit scholarship form"
              value={task2}
              onChange={(e) => { setTask2(e.target.value); setSubmitError(null); }}
            />
            {errors.taskErrors?.[1] && <span className="field-error" role="alert">{errors.taskErrors[1]}</span>}
          </div>
          <div className="field-full">
            <button
              type="button"
              className="btn-ghost btn-compact"
              aria-expanded={showClass}
              onClick={() => { setShowClass(!showClass); setSubmitError(null); }}
            >
              {showClass ? <ChevronUp size={16} aria-hidden="true" /> : <CalendarPlus size={16} aria-hidden="true" />}
              <span>{showClass ? "Hide today's class" : "Add today's next class (optional)"}</span>
            </button>
          </div>
          {showClass && (
            <div className="inline-course field-full">
              <div className="field">
                <label htmlFor="onb-class-title">Today&apos;s next class</label>
                <input
                  id="onb-class-title"
                  type="text"
                  maxLength={120}
                  placeholder="e.g. CS215 Lecture"
                  value={classTitle}
                  onChange={(e) => { setClassTitle(e.target.value); setSubmitError(null); }}
                />
                {errors.nextClass?.title && <span className="field-error" role="alert">{errors.nextClass.title}</span>}
              </div>
              <div className="form-grid form-grid-datetime">
                <div className="field">
                  <label htmlFor="onb-class-start">Start</label>
                  <input
                    id="onb-class-start"
                    type="time"
                    value={classStart}
                    onChange={(e) => { setClassStart(e.target.value); setSubmitError(null); }}
                  />
                  {errors.nextClass?.start_time && <span className="field-error" role="alert">{errors.nextClass.start_time}</span>}
                </div>
                <div className="field">
                  <label htmlFor="onb-class-end">End</label>
                  <input
                    id="onb-class-end"
                    type="time"
                    value={classEnd}
                    onChange={(e) => { setClassEnd(e.target.value); setSubmitError(null); }}
                  />
                  {errors.nextClass?.end_time && <span className="field-error" role="alert">{errors.nextClass.end_time}</span>}
                </div>
              </div>
              <div className="field">
                <label htmlFor="onb-class-loc">Location</label>
                <select
                  id="onb-class-loc"
                  value={classLocation}
                  onChange={(e) => setClassLocation(e.target.value as LocationTag)}
                >
                  {LOCATIONS.map((loc) => <option key={loc} value={loc}>{loc}</option>)}
                </select>
              </div>
            </div>
          )}
          {submitError && <span className="field-error field-full" role="alert">{submitError}</span>}
          <div className="row-actions field-full" style={{ marginTop: '0.25rem' }}>
            <button className="btn-primary" type="submit" disabled={saving} style={{ flex: 1 }}>
              <span>See my next move</span>
              <ArrowRight size={18} aria-hidden="true" />
            </button>
            <button
              className="btn-ghost"
              type="button"
              disabled={saving}
              onClick={() => { void finish({ nextClass: null, tasks: [] }); }}
            >
              Skip for now
            </button>
            <button className="btn-ghost btn-icon" type="button" disabled={saving} aria-label="Back to sleep anchors" onClick={onBack}>
              <ArrowLeft size={18} aria-hidden="true" />
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}
