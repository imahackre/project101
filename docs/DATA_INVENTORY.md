# Data inventory and RA 10173 mapping

**Status:** Active for Release 1 through Release 3 (`EN-05`, Issue #3)
**Last updated:** 2026-12-22
**Schema source:** `raquo_v2_blueprint.md` Section 6 (implemented in Dexie.js under `EN-03`)

## Classification and storage rules

Raquo v1 stores all user records locally on the student's device inside browser IndexedDB (Dexie.js) or the sandboxed Capacitor iOS WebView container. No user account, full name, email address, student ID, phone number, or GPS coordinate is collected in v1.

Each stored column falls into one of four sensitivity classes:

- **Config:** App preferences, internal keys, color codes, and schema timestamps.
- **Behavioral:** Energy ratings, duration estimates, focus minutes, actions, and calibration factors.
- **Routine/Schedule:** Sleep anchors, commute minutes, class times, dates, and campus/home tags.
- **Free-text PII:** User-typed text that can contain sensitive personal, health, or academic details.

**Default retention and exposure rules across all 9 tables:**

- **Retention:** Stored on-device until the student edits or deletes the record, runs `Erase All Data` (`SEC-03`), or clears browser storage (or Safari ITP evicts a non-installed tab after 7 days; mitigated by `SEC-01`, `SEC-04`, `SEC-06`).
- **Backup (`SEC-04`):** All 9 tables serialize into the local schema-versioned JSON backup on explicit user export.
- **Logs (`SEC-02`, `EN-07`):** Every `Free-text PII` column is stripped from production console logs and opt-in error reports.
- **Beta export (`US-25`):** Opt-in anonymized beta exports include only pseudonymized IDs plus `Behavioral` timing/tag fields; every `Free-text PII` and `Routine/Schedule` identifier is excluded.
- **Screen masking (`SEC-05`):** Browser `<title>`, optional local notifications, and masked card headers (`Hide titles`) never display `Free-text PII` columns when Classroom Privacy Mode is ON.

## IndexedDB table-by-table inventory

### 1. `user_settings` (singleton row, `id = 1`)

| Column | Type / format | Sensitivity | Exposure and handling rule |
|---|---|---|---|
| `id` | Integer (`1`) | Config | Local singleton key; included in JSON backup (`SEC-04`). |
| `target_bedtime` | Text (`HH:MM`) | Routine/Schedule | Local JITAI cutoff (`US-08`); excluded from logs and beta export. |
| `anchor_wake_earliest` | Text (`HH:MM`) | Routine/Schedule | Local wake-time advisor window (`US-15`); excluded from logs and beta export. |
| `anchor_wake_latest` | Text (`HH:MM`) | Routine/Schedule | Local wake-time advisor window (`US-15`); excluded from logs and beta export. |
| `default_commute_mins` | Integer | Routine/Schedule | Local gap and Morning Glance buffer (`US-17`); excluded from beta export. |
| `onboarding_completed` | Integer (`0`/`1`) | Config | Controls first-run routing (`US-01`, `US-02`). |
| `updated_at` | UTC ISO-8601 | Config | Last settings update timestamp (`NFR-05`). |

### 2. `courses`

| Column | Type / format | Sensitivity | Exposure and handling rule |
|---|---|---|---|
| `id` | Auto integer | Config | Local relational key; replaced by random UUID if referenced in `US-25`. |
| `code` | Text (unique) | Free-text PII | Course code (for example `CS201`); stripped from logs (`SEC-02`) and `US-25`. |
| `name` | Text | Free-text PII | Course title; masked under `SEC-05`; stripped from logs and `US-25`. |
| `color_hex` | Text (`#RRGGBB`) | Config | UI accent color only. |
| `ema_time_multiplier` | Real (`0.75-2.0`) | Behavioral | Planning fallacy calibrator (`US-19`); allowed in anonymized `US-25` export. |
| `created_at` | UTC ISO-8601 | Config | Creation timestamp (`NFR-05`). |

### 3. `fixed_blocks`

| Column | Type / format | Sensitivity | Exposure and handling rule |
|---|---|---|---|
| `id` | Auto integer | Config | Local relational key. |
| `course_id` | Nullable integer FK | Config | Links block to `courses.id` (`ON DELETE SET NULL`). |
| `title` | Text | Free-text PII | Class, workout, or personal block name; stripped from logs (`SEC-02`) and `US-25`; hidden in `SEC-05`. |
| `block_type` | Enum (`class`, `workout`, `org`, `personal`) | Routine/Schedule | Category tag for gap expansion; excluded from `US-25`. |
| `day_of_week` | Integer (`0-6`) | Routine/Schedule | Weekly recurrence day (`0=Mon..6=Sun`); excluded from `US-25`. |
| `start_time` | Text (`HH:MM`) | Routine/Schedule | Local block start for Layer 1/3a expander (`EN-03`); excluded from `US-25`. |
| `end_time` | Text (`HH:MM`) | Routine/Schedule | Local block end for Layer 1/3a expander (`EN-03`); excluded from `US-25`. |
| `location_tag` | Enum (`campus`, `home`, `other`) | Routine/Schedule | Coarse location label (never GPS); excluded from logs and `US-25`. |
| `is_active` | Integer (`0`/`1`) | Config | Soft toggle for semester changes (`US-05`). |

### 4. `block_exceptions`

| Column | Type / format | Sensitivity | Exposure and handling rule |
|---|---|---|---|
| `id` | Auto integer | Config | Local relational key. |
| `fixed_block_id` | Integer FK | Config | Links to `fixed_blocks.id` (`ON DELETE CASCADE`). |
| `exception_date` | Text (`YYYY-MM-DD`) | Routine/Schedule | Date of canceled or moved class (`US-12`); excluded from `US-25`. |
| `action` | Enum (`canceled`, `rescheduled`) | Behavioral | Exception type for gap recalculation (`US-12`). |
| `new_start_time` | Nullable text (`HH:MM`) | Routine/Schedule | Shifted start time when rescheduled; excluded from `US-25`. |
| `new_end_time` | Nullable text (`HH:MM`) | Routine/Schedule | Shifted end time when rescheduled; excluded from `US-25`. |
| `created_at` | UTC ISO-8601 | Config | Creation timestamp (`NFR-05`). |

### 5. `goals`

| Column | Type / format | Sensitivity | Exposure and handling rule |
|---|---|---|---|
| `id` | Auto integer | Config | Local relational key. |
| `course_id` | Nullable integer FK | Config | Links goal to `courses.id` (`ON DELETE SET NULL`). |
| `title` | Text | Free-text PII | Exam or project title; stripped from logs (`SEC-02`) and `US-25`; hidden in `SEC-05`. |
| `goal_type` | Enum (`exam`, `project`) | Behavioral | Drives spaced auto-chunking (`US-04`); safe for `US-25`. |
| `due_at` | UTC ISO-8601 | Routine/Schedule | Target deadline; used locally by Layer 2 and Layer 3a. |
| `total_est_minutes` | Integer | Behavioral | Planned study total; allowed in `US-25`. |
| `total_sessions` | Integer | Behavioral | Generated chunk count (`US-04`); allowed in `US-25`. |
| `created_at` | UTC ISO-8601 | Config | Creation timestamp (`NFR-05`). |

### 6. `tasks`

| Column | Type / format | Sensitivity | Exposure and handling rule |
|---|---|---|---|
| `id` | Auto integer | Config | Local relational key; pseudonymized if referenced in `US-25`. |
| `parent_goal_id` | Nullable integer FK | Config | Links chunk to `goals.id` (`ON DELETE CASCADE`). |
| `session_index` | Nullable integer | Behavioral | Chunk order (for example `2` of `6`); allowed in `US-25`. |
| `course_id` | Nullable integer FK | Config | Links task to `courses.id` (`ON DELETE SET NULL`). |
| `domain` | Enum (`study`, `errand`) | Behavioral | Drives generic mask label (`Study block` / `Errand`) in `SEC-05`; allowed in `US-25`. |
| `title` | Text | Free-text PII | Sensitive user text; masked under `SEC-05`; stripped from `SEC-02`, `EN-07`, and `US-25`. |
| `first_tiny_step` | Nullable text | Free-text PII | Implementation-intention cue; stripped from `SEC-02`, `EN-07`, and `US-25`. |
| `due_at` | Nullable UTC ISO-8601 | Routine/Schedule | Deadline for urgency scoring and CSP; only relative lead-time buckets exported if needed. |
| `target_date` | Nullable text (`YYYY-MM-DD`) | Routine/Schedule | Spaced chunk date (`US-04`); excluded from `US-25`. |
| `est_minutes` | Integer | Behavioral | Initial duration estimate; allowed in `US-25` for calibration metrics. |
| `remaining_minutes` | Integer | Behavioral | Unfinished estimate for gap fit (`US-07`, `US-11`); allowed in `US-25`. |
| `actual_minutes` | Integer | Behavioral | Logged work minutes for EMA calibration (`US-19`); allowed in `US-25`. |
| `energy_level` | Enum (`low`, `medium`, `high`) | Behavioral | Triage filter and scoring input; allowed in `US-25`. |
| `context_tag` | Enum (`any`, `phone`, `laptop`, `campus`, `home`) | Behavioral | Coarse context filter; allowed in `US-25`. |
| `priority_weight` | Enum (`low`, `medium`, `high`) | Behavioral | Relative importance weight; allowed in `US-25`. |
| `is_heavy` | Integer (`0`/`1`) | Behavioral | Triggers 15m starter sprint framing (`US-07`, `US-20`); allowed in `US-25`. |
| `status` | Enum (`open`, `done`, `archived`) | Behavioral | Lifecycle status; allowed in `US-25`. |
| `snoozed_until` | Nullable UTC ISO-8601 | Behavioral | Cooldown timestamp (`US-10`); excluded from logs. |
| `created_at` | UTC ISO-8601 | Config | Creation timestamp (`NFR-05`). |
| `completed_at` | Nullable UTC ISO-8601 | Behavioral | Completion timestamp (`NFR-05`); allowed in `US-25`. |

### 7. `triage_sessions`

| Column | Type / format | Sensitivity | Exposure and handling rule |
|---|---|---|---|
| `id` | Auto integer | Config | Local relational key; pseudonymized in `US-25`. |
| `energy_level` | Enum (`low`, `medium`, `high`) | Behavioral | Check-in energy state (`US-06`); allowed in `US-25`. |
| `available_minutes` | Integer | Behavioral | Active free gap length; allowed in `US-25`. |
| `context_tag` | Enum (`any`, `phone`, `laptop`, `campus`, `home`) | Behavioral | Check-in context (`US-06`); allowed in `US-25`. |
| `created_at` | UTC ISO-8601 | Behavioral | Session timestamp (`NFR-05`); allowed in `US-25`. |

### 8. `task_events`

| Column | Type / format | Sensitivity | Exposure and handling rule |
|---|---|---|---|
| `id` | Auto integer | Config | Local relational key. |
| `session_id` | Nullable integer FK | Config | Links event to `triage_sessions.id` (`ON DELETE SET NULL`). |
| `task_id` | Nullable integer FK | Config | Links event to `tasks.id` (`ON DELETE CASCADE`); pseudonymized in `US-25`. |
| `event_category` | Enum (`task`, `break`, `movement`) | Behavioral | Distinguishes study tasks, recovery breaks, and movement cards; allowed in `US-25`. |
| `action` | Enum (`started`, `partial`, `completed`, `snoozed`, `rolled_over`, `shrunk`) | Behavioral | Core initiation and snooze outcome; allowed in `US-25`. |
| `minutes_logged` | Integer | Behavioral | Focus duration logged (`US-11`); allowed in `US-25`. |
| `created_at` | UTC ISO-8601 | Behavioral | Event timestamp (`NFR-05`); allowed in `US-25`. |

### 9. `nightly_reflections`

| Column | Type / format | Sensitivity | Exposure and handling rule |
|---|---|---|---|
| `id` | Auto integer | Config | Local relational key. |
| `reflection_date` | Text (`YYYY-MM-DD`, unique) | Routine/Schedule | One row per local day (`US-20`); allowed in `US-25` as relative day index. |
| `blocker_reason` | Enum (`on_track`, `underestimated_time`, `low_energy`, `surprise_workload`) | Behavioral | Structured 1-tap blocker enum (zero free text); allowed in `US-25`. |
| `tasks_completed` | Integer | Behavioral | Daily completed count; allowed in `US-25`. |
| `focus_minutes` | Integer | Behavioral | Daily logged focus minutes; allowed in `US-25`. |
| `created_at` | UTC ISO-8601 | Config | Creation timestamp (`NFR-05`). |

## Non-IndexedDB local browser state

Small non-PII UI state keys live in `localStorage` or `sessionStorage`: active focus timer UTC start metadata (`raquo:active_focus_session:v1`, `US-11`), calm storage durability / Home Screen reminder dismissal (`raquo:storage_reminder_dismissed:v1`, `SEC-01` / `SEC-06`), Daylight Paper / Midnight Den theme preference (`raquo:theme`), and planned R2/R3 preferences (Classroom Privacy Mode `SEC-05`, `Hide titles` toggle, last Morning Glance date `US-17`, and opt-in flags for beta export `US-25` and error reporting `EN-07`). Static app bundles live in Service Worker Cache Storage. All of these stores are cleared alongside IndexedDB by `Erase All Data` (`SEC-03`).

## RA 10173 (Philippine Data Privacy Act) basis and rights mapping

Because Raquo v1 has no backend server, the student retains direct physical custody of all personal records on their own browser or iPhone. For campus beta testing (`US-25`) and public static distribution (`SEC-07`), the design applies the RA 10173 principles of transparency, legitimate purpose, and proportionality:

| RA 10173 principle or data subject right | How Raquo v1 fulfills it | Linked backlog control |
|---|---|---|
| Lawful basis and proportionality | Core planning stores data only on the student's device without accounts, identity fields, or remote servers. Optional beta research export and optional crash reporting rely on explicit, separate opt-in consent. | `SEC-01`, `SEC-02`, `US-25`, `EN-07` |
| Right to be informed (Notice) | Hosted `/privacy` page and in-app Settings notice explain browser-local storage, Safari 7-day tab eviction vs. Home Screen install, and exact fields included in optional beta exports. | `SEC-07`, `SEC-06`, `US-25` |
| Right to access and data portability | Students can export all 9 IndexedDB tables at any time as a readable, schema-versioned JSON file and restore it atomically on the same or another browser. | `SEC-04` |
| Right to erasure or blocking | Two-step `Erase All Data` deletes IndexedDB, `localStorage`, `sessionStorage`, and Service Worker caches immediately with zero residual cloud copy. | `SEC-03` |
| Right to object and withdraw consent | Declining or withdrawing beta consent (`US-25`) or disabling error reporting (`EN-07`) stops packaging or transmission immediately without locking any app feature or deleting local tasks. | `US-25`, `EN-07` |
| Security of personal data | HTTPS hosting, strict `Content-Security-Policy`, zero third-party trackers, PII-scrubbed logs, sanitized `.ics`/JSON parsing, and Classroom Privacy Mode ON by default. | `SEC-01`, `SEC-02`, `SEC-05`, `SEC-08` |
