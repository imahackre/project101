# PulsePlan (initial product name) v2 — Research-Backed Technical & UX Blueprint

**Product Type:** Native Mobile Student Life & Study Triage App  
**Core Thesis:** Replace cluttered, guilt-inducing student dashboards with a calm, anti-dashboard native app that answers *"What is the best thing I can realistically do right now?"* by combining behavioral science, sleep physiology, rolling-horizon scheduling, JITAI guardrails, and lightweight Constraint Satisfaction (CSP) feasibility checks.

## 1. Evidence-Based Design Foundation

Every core UX and algorithmic decision in PulsePlan v2 maps directly to empirical research in cognitive psychology, sleep science, HCI, and mobile health:

| Research Area & Source | Empirical Finding | Concrete Design Decision in PulsePlan v2 |
| :--- | :--- | :--- |
| **Mood-Regulation Procrastination** (Sirois & Pychyl, 2013) | Procrastination is short-term mood repair to avoid aversive tasks; guilt triggers "inaction inertia." | Zero red overdue walls or broken-streak penalties; neutral Nightly Reset + "Feels Heavy" 15m starter sprints. |
| **Choice Overload & Hick's Law** (Iyengar & Lepper, 2000; Hick, 1952) | In a college essay study ($N=193$), 74% completed the task under limited choice vs. 60% under extensive choice. | Hide the full backlog by default; cap the Now screen to **1–3 curated triage cards**. |
| **Temporal Motivation Theory** (Steel & König, 2006; Steel, 2007) | Motivation scales with Expectancy $\times$ Value and drops sharply with Delay and Impulsiveness; 80%–95% of college students procrastinate. | Auto-split distant exams into near-term milestones and surface a **First 2-Minute Action** to raise Expectancy. |
| **Implementation Intentions** (Gollwitzer & Sheeran, 2006) | Meta-analysis of 94 tests ($>8,000$ participants) found "if-then" situational plans boosted goal attainment ($d = 0.65$). | Bind triage directly to situational cues (energy + time + device/location) and a concrete physical starter cue. |
| **Planning Fallacy** (Buehler, Griffin, & Ross, 1994) | Students finished 68% of past projects late; only 29.7%–43.6% finished within predicted time. | Track predicted vs. actual minutes per course using an **EMA time calibrator** and support partial progress logging. |
| **Self-Regulated Learning Cycle** (Zimmerman, 2000; 2002) | Effective learners cycle through Forethought $\rightarrow$ Performance $\rightarrow$ Self-Reflection; self-recording triggers *reactivity*. | Core navigation mirrors the 3-phase cycle: **Now** (Forethought) $\rightarrow$ **Focus Timer** (Performance) $\rightarrow$ **Nightly Reset** (Self-Reflection). |
| **Distributed Practice** (Cepeda et al., 2006) | Meta-analysis of 317 experiments proved spaced study across days outperforms massed cramming. | Auto-chunk exams/projects ($>60\text{m}$) into 30–45m sessions spaced across days via a CSP spacing constraint. |
| **Rest & Sleep Consistency** (Albulescu et al., 2022; Okano et al., 2019) | Breaks $>10\text{m}$ restore performance after depleting tasks; sleep duration, quality, and consistency explain 24.44% of college grade variance. | Auto-prompt 10–15m recovery breaks after 45–60m High Focus blocks; enforce a 60m pre-bedtime cutoff. |
| **Social Jetlag & Sleep Inertia** (Wittmann et al., 2006; Hu et al., 2026) | Irregular wake times degrade mood/grades; cognitive judgment lags for 15+ min after waking. | Anchor wake-up alarm to a consistent window ($\pm 30\text{–}60\text{m}$) and show a zero-decision **Morning Glance** on wake. |
| **Cognitive Offloading** (Masicampo & Baumeister, 2011) | Unplanned life errands trigger Zeigarnik intrusive thoughts during study; planning them suspends interference. | Unified capture for `Study` and `Life / Errand` tasks, routing errands into Low-Battery/Transition gaps. |
| **Acute Exercise & Cognition** (Chang et al., 2015; Samani & Heath, 2018) | 20m moderate exercise (+10m warm-up/cooldown) is the cognitive sweet spot; 10m aerobic bouts also boost attention control. | Context-aware movement cards: **10m Campus Walk** for short gaps vs. **35m Home Workout** block for longer home gaps. |
| **Mobile Card UX & Mixed-Initiative** (NN/G, 2018; Horvitz, 1999) | Horizontal swipe works on mobile for tiny sets with clear cues; intelligent systems must keep user control and low rejection cost. | Horizontal swipe strictly capped to 3 full-screen cards (dots + peeking edge); standard vertical scroll on Backlog/Schedule; 1-tap `Not Now`. |

## 2. Native Mobile Architecture

### Why Native Is Required
A Progressive Web App (PWA) cannot reliably fire exact wake-up alarms when a phone screen is locked or suspended, nor can it render native Lock Screen / Home Screen widgets. Going native unlocks:
- **Reliable OS Alarms:** Apple **AlarmKit** (iOS) and **AlarmManager + Full-Screen Intent** (Android) so the schedule-aware wake-up alarm rings reliably even under Do Not Disturb or background suspension.
- **Zero-Friction Widgets:** Lock Screen / Home Screen widget displaying the current `#1 Best Next Move` plus a 1-tap `+` Quick Capture and `Class Canceled` shortcut.
- **Offline-First Local Execution:** All scheduling, JITAI rules, EMA calibration, and CSP feasibility checks run locally on-device against **SQLite** in under 5 milliseconds—working seamlessly in campus Wi-Fi dead zones.

### Recommended Stack (Solo Developer / Small Student Team)
- **Cross-Platform (Fastest Path to iOS + Android):** **React Native (Expo with native config plugins)** or **Flutter** + local **SQLite** (`expo-sqlite` / `drift`), paired with native alarm & widget extensions.
- **iOS-First Alternative:** **Swift + SwiftUI + SwiftData/SQLite + AlarmKit + WidgetKit** (cleanest native feel if initially targeting iPhone users).
- **Optional Cloud Sync (v1.5+):** Lightweight Flask or Supabase sync layer for multi-device backup; never required on the critical path of triage.

## 3. UX Architecture & Screen-by-Screen Flow

### Screen 0: Progressive Onboarding (< 60 Seconds)
Avoid mandatory full-semester setup forms that trigger onboarding drop-off:
1. **Anchor Sleep Setup (10s):** Set target bedtime (e.g., `11:30 PM`) and consistent wake window (e.g., `7:00–7:45 AM`).
2. **Instant First Context (20s):** Add *just* today's next class (skippable) and 1–2 real upcoming tasks or exams.
3. **Immediate Aha Moment:** Drop directly into the live **Now** screen with a real recommendation.
4. **Deferred Full Timetable:** Prompt to add the full weekly class schedule *after* the student completes their first focus block (supporting quick manual grid entry, `.ics` calendar import, or timetable photo OCR).

### Screen 1: Schedule-Aware Alarm & Morning Glance
- **Consistent Anchor Alarm:** Automatically sets tomorrow's wake time inside the student's consistent anchor window, pulling earlier only when an early class strictly requires it (displaying a gentle Social Jetlag warning if wake time swings by more than 60 minutes).
- **Zero-Decision Morning Glance (First 15–20 Minutes):** Dismissing the alarm opens a calm, read-only summary respecting sleep inertia:
  - First class time + commute buffer
  - Count of today's top priorities (no overwhelming list)
  - Single soft CTA: *"I'm ready — Start my day"* (launches the interactive Energy Check-In once awake).

### Screen 2: Anti-Dashboard "Now" Screen (Full-Screen Swipeable Cards)
- **Top Strip (Compact Check-In Bar):**
  - Energy pills: `Low Battery` | `Medium` | `High Focus`
  - Context chips: `Campus` | `Home` | `Phone Only` | `Laptop`
  - Auto-computed current gap badge from Layer 1 (e.g., `45m free until CS215` — tappable to override manually).
- **Silent CSP Banner (Conditional):** Hidden when the next 48–72 hours are feasible. Appears as a single calm card header only when Forward Checking detects a deadline cliff (*"Next 48h overbooked by ~1.5h — starting Lab 4 today avoids a Thursday crunch"*).
- **Full-Screen Focus Card Deck (Strictly Capped at 3 Cards):**
  - Horizontal swipe with a visible peeking edge of Card #2 and pagination dots (`1 of 3`).
  - **Card Anatomy:**
    - Domain & Course Pill (`CS201 · Study`, `Life / Errand`, `Movement Reset`, or `Recovery Break`) + Match %
    - Task or Spaced Session Title (e.g., *Algorithms Midterm · Session 2 of 6*)
    - **First 2-Minute Action** callout box (e.g., *"Open Ch. 5 slides and summarize slide 1–3"*)
    - Calibrated duration badge (e.g., `35m` — adjusted by EMA) + due countdown
    - **Bottom Thumb-Zone Actions (Fitts's Law):** Large primary **Start**, secondary **Done**, and **Not Now** (snoozes 2h and smoothly advances to Card #2).

### Screen 3: 1-Tap Exception Handling (Sudden Professor Changes)
Tapping the current or upcoming class pill at the top of the **Now** screen opens a 3-button exception sheet:
- **Class Canceled** $\rightarrow$ writes an exception record for today and immediately converts that slot into a free gap.
- **Moved / Delayed** $\rightarrow$ shifts today's start/end time by `+30m` or `+1h`.
- **Deadline Pushed** (on any task card) $\rightarrow$ shifts `due_at` forward and re-runs the 48h CSP check.

### Screen 4: Focus Execution & Post-Sprint Recovery
- Full-screen distraction-free countdown ring displaying the task title and **First 2-Minute Action**.
- Controls: `Pause / Resume`, `Mark Done`, `Log Partial Progress` (subtracts actual minutes worked and updates EMA calibration), and `Snooze 2h`.
- **Automatic Recovery Trigger:** Completing 45–60 minutes of `High Focus` work automatically presents a **10–15m Recovery Break** card before allowing another heavy session.

### Screen 5: Secondary Views (Standard Vertical Scroll)
- **Quick Capture (`+` FAB):** Unified input for `Study` tasks, `Life / Errands`, or `Exams / Big Projects` (auto-chunks anything $>60\text{m}$), with optional **Feels Heavy** toggle and **First 2-Minute Action** field.
- **Backlog & Weekly Schedule:** Standard vertical scroll for scanning open/snoozed/done items, unsnoozing, or editing weekly fixed anchors.
- **2-Minute Nightly Reset:** Displays today's completed count and logged focus minutes, offers 1-tap `Roll +24h` or `Shrink to 15m` for unfinished items, and logs a 1-tap adaptive reflection (*Underestimated time · Low energy · Surprise workload · On track*).

## 4. Spaced Exam & Project Chunking

When a student creates a goal with `goal_type IN ('exam', 'project')` and `total_est_minutes > 60`:
1. **Decompose:** Split `total_est_minutes` into $k = \lceil \text{total\_est\_minutes} / 35 \rceil$ incremental sessions of 30–45 minutes each, linked via `parent_goal_id`.
2. **Assign Progressive Target Windows:** Distribute target dates evenly across `[today, due_date - 1 day]` so the student never leaves review to the final night.
3. **Enforce Spacing in CSP:** Add a constraint limiting the same `parent_goal_id` to at most 1–2 sessions per calendar day whenever multiple days remain, implementing Cepeda et al.'s (2006) distributed practice effect.
4. **Hide Complexity:** The **Now** screen surfaces only the next uncompleted session (`Session 2 of 6`), keeping initiation friction low.

## 5. The 3-Layer Hybrid Algorithm

### Layer 1: Rolling-Horizon Gap Finder ($O(N \log N)$)
Computes real available time windows dynamically rather than rigidly locking the whole day:
```python
def compute_free_gaps(now, bedtime_cutoff, fixed_blocks, exceptions):
    active = apply_today_exceptions(fixed_blocks, exceptions)
    # Sort and merge overlapping fixed intervals (classes, protected workouts)
    active.sort(key=lambda b: b.start)
    merged = []
    for block in active:
        if block.end <= now or block.start >= bedtime_cutoff:
            continue
        start = max(block.start, now)
        end = min(block.end, bedtime_cutoff)
        if merged and start <= merged[-1][1]:
            merged[-1] = (merged[-1][0], max(merged[-1][1], end))
        else:
            merged.append((start, end))

    gaps = []
    cursor = now
    for start, end in merged:
        if start - cursor >= 10:  # minimum usable gap: 10 minutes
            gaps.append((cursor, start))
        cursor = max(cursor, end)
    if bedtime_cutoff - cursor >= 10:
        gaps.append((cursor, bedtime_cutoff))
    return gaps
```

### Layer 2: JITAI Policy Guardrails + Multi-Criteria Triage
**Stage A — JITAI Guardrail Rules (Evaluated First):**
1. **Bedtime Protection:** If `bedtime_cutoff - now <= 60 min`, suppress `High Focus` study tasks and surface the **Nightly Reset** card.
2. **Cognitive Recovery:** If `continuous_high_focus_mins >= 45`, inject a **10–15m Recovery Break** as Card #1.
3. **Context-Aware Movement Reset:** If `energy == 'low'` AND `movement_logged_today == False`:
   - On `Campus` with `gap >= 15m` $\rightarrow$ inject optional **10m Brisk Campus Walk** card.
   - At `Home` with `gap >= 40m` $\rightarrow$ inject optional **35m Workout Block** (`20m` moderate exercise + `15m` warm-up/cooldown/shower buffer).

**Stage B — Weighted Multi-Criteria Triage Score:**
Hard-filter completed, snoozed, and context-incompatible tasks, then score surviving candidates:

$$S = 0.45\,U + 0.30\,E + 0.15\,T + 0.10\,P + B_{\text{domain}}$$

- **Urgency ($U$):** $\frac{1}{1 + \text{hours\_left}/24}$, clamped to $1.0$ if past due.
- **Energy Match ($E$):** $1.0$ exact match, $0.6$ easier than current energy, $0.2$ harder than current energy.
- **Time Fit ($T$):** $\min\left(1.0, \frac{\text{calibrated\_remaining\_mins}}{\text{available\_gap\_mins}}\right)$. If `is_heavy == True` or no task fits the gap, wrap the top urgent task in a **15–20m Starter Sprint**.
- **Academic Weight ($P$):** `high` = $1.0$, `medium` = $0.6$, `low` = $0.3$.
- **Domain Routing Bonus ($B_{\text{domain}}$):** $+0.08$ for `errand` tasks when `energy == 'low'` or `context IN ('phone', 'any')` during non-peak transition gaps; $-0.15$ for `errand` tasks during `High Focus` + `Laptop` blocks so errands offload mental clutter without hijacking deep study.

### Layer 3: 48–72h CSP Feasibility Checker + Online Adaptation
**Layer 3a — Silent Deadline-Cliff Detector (Backtracking + MRV + Forward Checking):**
- **Variables:** All open task/exam sessions due within the next 72 hours.
- **Domains:** Free gaps returned by Layer 1 across the next 72 hours where `gap.duration >= task.calibrated_minutes` and `gap.end <= task.due_at`.
- **Constraints:**
  - *Capacity:* Sum of tasks assigned to a gap $\le$ `gap.duration` (reserving a 10m break after every 50m of High Focus work).
  - *Spacing:* At most 2 sessions sharing the same `parent_goal_id` per calendar day.
- **Search Strategy:** Select the unassigned task with the **Minimum Remaining Values (MRV)** (fewest legal gaps left). After each assignment, run **Forward Checking** to prune remaining domains; if any unassigned task's domain becomes empty, backtrack. If no complete assignment exists, compute the overflow minutes and surface a single calm warning banner on the **Now** screen.

**Layer 3b — Personalization Loop:**
- **v1 (Day 1 — Zero Cold-Start):** Per-course **Exponential Moving Average (EMA)** to correct the Planning Fallacy:
  $$\text{multiplier}_{\text{new}} = 0.7 \cdot \text{multiplier}_{\text{old}} + 0.3 \cdot \frac{\text{actual\_minutes}}{\text{estimated\_minutes}}$$
  Clamped to $[0.75, 2.0]$ so outlier distractions don't distort future estimates.
- **v2 (Post-Beta, 3–4+ Weeks of Logs):** Introduce a lightweight **Contextual Multi-Armed Bandit** (LinUCB / Thompson Sampling) trained on `task_events` (`completed` vs. `snoozed`) to tune movement-prompt timing and card ranking per student, explicitly modeling **"do nothing"** to prevent intervention fatigue.

## 6. Updated Relational Database Schema (SQLite On-Device)

```sql
CREATE TABLE user_settings (
    id                      INTEGER PRIMARY KEY CHECK (id = 1),
    target_bedtime          TEXT NOT NULL DEFAULT '23:30',   -- HH:MM
    anchor_wake_earliest    TEXT NOT NULL DEFAULT '07:00',
    anchor_wake_latest      TEXT NOT NULL DEFAULT '07:45',
    default_commute_mins    INTEGER NOT NULL DEFAULT 25,
    onboarding_completed    INTEGER NOT NULL DEFAULT 0,
    updated_at              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE courses (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    code                TEXT NOT NULL UNIQUE,                -- e.g., 'CS201'
    name                TEXT NOT NULL,
    color_hex           TEXT NOT NULL DEFAULT '#3186ff',
    ema_time_multiplier REAL NOT NULL DEFAULT 1.0,           -- Planning Fallacy calibrator
    created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE fixed_blocks (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    course_id       INTEGER REFERENCES courses(id) ON DELETE SET NULL,
    title           TEXT NOT NULL,
    block_type      TEXT NOT NULL CHECK (block_type IN ('class', 'workout', 'org', 'personal')),
    day_of_week     INTEGER NOT NULL CHECK (day_of_week BETWEEN 0 AND 6), -- 0=Mon..6=Sun
    start_time      TEXT NOT NULL,                           -- HH:MM
    end_time        TEXT NOT NULL,                           -- HH:MM
    location_tag    TEXT NOT NULL DEFAULT 'campus' CHECK (location_tag IN ('campus', 'home', 'other')),
    is_active       INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE block_exceptions (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    fixed_block_id  INTEGER NOT NULL REFERENCES fixed_blocks(id) ON DELETE CASCADE,
    exception_date  TEXT NOT NULL,                           -- YYYY-MM-DD
    action          TEXT NOT NULL CHECK (action IN ('canceled', 'rescheduled')),
    new_start_time  TEXT,                                    -- HH:MM if rescheduled
    new_end_time    TEXT,                                    -- HH:MM if rescheduled
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (fixed_block_id, exception_date)
);

CREATE TABLE goals (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    course_id           INTEGER REFERENCES courses(id) ON DELETE SET NULL,
    title               TEXT NOT NULL,                       -- e.g., 'Algorithms Midterm'
    goal_type           TEXT NOT NULL CHECK (goal_type IN ('exam', 'project')),
    due_at              DATETIME NOT NULL,
    total_est_minutes   INTEGER NOT NULL,
    total_sessions      INTEGER NOT NULL,
    created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE tasks (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    parent_goal_id    INTEGER REFERENCES goals(id) ON DELETE CASCADE,
    session_index     INTEGER,                               -- e.g., 2 (of 6)
    course_id         INTEGER REFERENCES courses(id) ON DELETE SET NULL,
    domain            TEXT NOT NULL DEFAULT 'study' CHECK (domain IN ('study', 'errand')),
    title             TEXT NOT NULL,
    first_tiny_step   TEXT,                                  -- Implementation intention cue
    due_at            DATETIME,
    target_date       TEXT,                                  -- YYYY-MM-DD for spaced chunks
    est_minutes       INTEGER NOT NULL DEFAULT 30,
    remaining_minutes INTEGER NOT NULL DEFAULT 30,
    actual_minutes    INTEGER NOT NULL DEFAULT 0,
    energy_level      TEXT NOT NULL CHECK (energy_level IN ('low', 'medium', 'high')),
    context_tag       TEXT NOT NULL CHECK (context_tag IN ('any', 'phone', 'laptop', 'campus', 'home')),
    priority_weight   TEXT NOT NULL DEFAULT 'medium' CHECK (priority_weight IN ('low', 'medium', 'high')),
    is_heavy          INTEGER NOT NULL DEFAULT 0,            -- Triggers 15m starter sprint
    status            TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'done', 'archived')),
    snoozed_until     DATETIME,
    created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at      DATETIME
);

CREATE TABLE triage_sessions (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    energy_level        TEXT NOT NULL CHECK (energy_level IN ('low', 'medium', 'high')),
    available_minutes   INTEGER NOT NULL,
    context_tag         TEXT NOT NULL CHECK (context_tag IN ('any', 'phone', 'laptop', 'campus', 'home')),
    created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE task_events (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id      INTEGER REFERENCES triage_sessions(id) ON DELETE SET NULL,
    task_id         INTEGER REFERENCES tasks(id) ON DELETE CASCADE,
    event_category  TEXT NOT NULL DEFAULT 'task' CHECK (event_category IN ('task', 'break', 'movement')),
    action          TEXT NOT NULL CHECK (action IN ('started', 'partial', 'completed', 'snoozed', 'rolled_over', 'shrunk')),
    minutes_logged  INTEGER NOT NULL DEFAULT 0,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE nightly_reflections (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    reflection_date TEXT NOT NULL UNIQUE,                    -- YYYY-MM-DD
    blocker_reason  TEXT NOT NULL CHECK (blocker_reason IN ('on_track', 'underestimated_time', 'low_energy', 'surprise_workload')),
    tasks_completed INTEGER NOT NULL DEFAULT 0,
    focus_minutes   INTEGER NOT NULL DEFAULT 0,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_tasks_triage ON tasks (status, snoozed_until, due_at);
CREATE INDEX idx_tasks_goal ON tasks (parent_goal_id, session_index);
CREATE INDEX idx_exceptions_date ON block_exceptions (exception_date, fixed_block_id);
CREATE INDEX idx_events_task ON task_events (task_id, created_at);
```

## 7. Phased Implementation Roadmap

1. **Phase 1 — Core Native MVP (Weeks 1–3):** Local SQLite schema, Progressive Onboarding, Layer 1 Gap Finder, Layer 2 JITAI + Triage Engine, full-screen 3-card swipeable Now screen, Focus Timer, Quick Add (with spaced exam auto-chunking), and 1-tap Class Canceled exceptions.
2. **Phase 2 — Sleep, CSP & Polish (Weeks 4–5):** Native wake-up alarm (AlarmKit / AlarmManager) with Morning Glance, Layer 3a 48–72h CSP Deadline-Cliff Detector (Backtracking + MRV + Forward Checking), EMA Planning Fallacy calibration, Nightly Reset reflections, and Home/Lock Screen widgets.
3. **Phase 3 — Validation & Adaptation (Weeks 6+):** Run a 2-week beta with 15–30 college students measuring task initiation rate, snooze rate, and calibration accuracy; introduce optional cloud sync and Layer 3b Contextual Bandit tuning once real `task_events` logs accumulate.

## 8. References (APA 7th Edition)

- Albulescu, P., Macsinga, I., Rusu, A., Sulea, C., Bodnaru, A., & Tulbure, B. T. (2022). "Give me a break!" A systematic review and meta-analysis on the efficacy of micro-breaks for increasing well-being and performance. *PLOS ONE*, 17(8), e0272460. https://doi.org/10.1371/journal.pone.0272460
- Buehler, R., Griffin, D., & Ross, M. (1994). Exploring the "planning fallacy": Why people underestimate their task completion times. *Journal of Personality and Social Psychology*, 67(3), 366–381. https://doi.org/10.1037/0022-3514.67.3.366
- Cepeda, N. J., Pashler, H., Vul, E., Wixted, J. T., & Rohrer, D. (2006). Distributed practice in verbal recall tasks: A review and quantitative synthesis. *Psychological Bulletin*, 132(3), 354–380. https://doi.org/10.1037/0033-2909.132.3.354
- Chang, Y.-K., Chu, C.-H., Wang, C.-C., Wang, Y.-C., Song, T.-F., Tsai, C.-L., & Etnier, J. L. (2015). Dose-response relation between exercise duration and cognition. *Medicine & Science in Sports & Exercise*, 47(1), 159–165. https://doi.org/10.1249/MSS.0000000000000383
- Chang, Y.-K., Labban, J. D., Gapin, J. I., & Etnier, J. L. (2012). The effects of acute exercise on cognitive performance: A meta-analysis. *Brain Research*, 1453, 87–101. https://doi.org/10.1016/j.brainres.2012.02.068
- Gollwitzer, P. M., & Sheeran, P. (2006). Implementation intentions and goal achievement: A meta-analysis of effects and processes. *Advances in Experimental Social Psychology*, 38, 69–119. https://doi.org/10.1016/S0065-2601(06)38002-1
- Horvitz, E. (1999). Principles of mixed-initiative user interfaces. In *Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI '99)* (pp. 159–166). ACM. https://doi.org/10.1145/302979.303030
- Hu, C., Shimane, D., Nakahara, K., & Takeda, M. (2026). Region and frequency specific cortical recovery from sleep inertia following a deep NREM afternoon nap. *Communications Biology*. https://doi.org/10.1038/s42003-026-11356-9
- Iyengar, S. S., & Lepper, M. R. (2000). When choice is demotivating: Can one desire too much of a good thing? *Journal of Personality and Social Psychology*, 79(6), 995–1006. https://doi.org/10.1037/0022-3514.79.6.995
- Masicampo, E. J., & Baumeister, R. F. (2011). Consider it done! Plan making can eliminate the cognitive effects of unfulfilled goals. *Journal of Personality and Social Psychology*, 101(4), 667–683. https://doi.org/10.1037/a0024192
- Nahum-Shani, I., Smith, S. N., Spring, B. J., Collins, L. M., Witkiewitz, K., Tewari, A., & Murphy, S. A. (2018). Just-in-Time Adaptive Interventions (JITAIs) in mobile health: Key components and design principles for ongoing health behavior support. *Annals of Behavioral Medicine*, 52(6), 446–462. https://doi.org/10.1007/s12160-016-9830-8
- Okano, K., Kaczmarzyk, J. R., Dave, N., Gabrieli, J. D. E., & Grossman, J. C. (2019). Sleep quality, duration, and consistency are associated with better academic performance in college students. *npj Science of Learning*, 4, 16. https://doi.org/10.1038/s41539-019-0055-z
- Samani, A., & Heath, M. (2018). Executive-related oculomotor control is improved following a 10-minute single-bout of aerobic exercise: Evidence from the antisaccade task. *Neuropsychologia*, 108, 73–81. https://doi.org/10.1016/j.neuropsychologia.2017.11.029
- Sirois, F., & Pychyl, T. (2013). Procrastination and the priority of short-term mood regulation: Consequences for future self. *Social and Personality Psychology Compass*, 7(2), 115–127. https://doi.org/10.1111/spc3.12011
- Steel, P. (2007). The nature of procrastination: A meta-analytic and theoretical review of quintessential self-regulatory failure. *Psychological Bulletin*, 133(1), 65–94. https://doi.org/10.1037/0033-2909.133.1.65
- Steel, P., & König, C. J. (2006). Integrating theories of motivation. *Academy of Management Review*, 31(4), 889–913. https://doi.org/10.5465/amr.2006.22527462
- Tewari, A., & Murphy, S. A. (2017). From ads to interventions: Contextual bandits in mobile health. In J. M. Rehg, S. A. Murphy, & S. Kumar (Eds.), *Mobile Health* (pp. 495–517). Springer.
- Wittmann, M., Dinich, J., Merrow, M., & Roenneberg, T. (2006). Social jetlag: Misalignment of biological and social time. *Chronobiology International*, 23(1–2), 497–509. https://doi.org/10.1080/07420520500545979
- Zimmerman, B. J. (2002). Becoming a self-regulated learner: An overview. *Theory Into Practice*, 41(2), 64–70. https://doi.org/10.1207/s15430421tip4102_2
