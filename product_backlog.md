# Product backlog

## Team information

- Team name: Solo developer (sire)
- Project title: PulsePlan (working title)
- Primary user group for the first release: College students (iPhone, Android, and laptop via PWA; plus personal sideloaded `.ipa` for the developer's iPhone)
- Stack and platform target: Vite + React + TypeScript + Dexie.js (IndexedDB) PWA for public release ($0) + Capacitor unsigned `.ipa` via GitHub Actions `macos-latest` for personal iPhone sideloading
- Format: User stories with one use case, plus enabler and security stories
- Source blueprint: `/home/sire/project-101/pulseplan_v2_blueprint.md`

| Member | GitHub username | Role |
|---|---|---|
| sire | imahackre | Solo developer (Product, Engineering, QA) |

## 1. Evidence summary

No primary student interviews have been run yet. This initial backlog draws from the project blueprint, the research papers cited in that blueprint, a UX psychology video transcript, and web/PWA security, sideloading, and storage documentation. Planned interviews are tracked as enabler `EN-06` and will update this table once completed.

| Code | Source | Type | Date | Notes |
|---|---|---|---|---|
| B1 | PulsePlan v2 technical and UX blueprint (`pulseplan_v2_blueprint.md`) | Internal spec | 2026-12-20 | Architecture, 3-layer algorithm, screen flows, 9-table schema, and phased roadmap (v1 intentionally adapts Section 2 to a $0 PWA + personal `.ipa`) |
| L | Research literature cited in B1 (behavioral psychology, sleep science, HCI, mHealth) | Primary literature | 1994-2026 | Empirical basis for anti-guilt triage, spaced sessions, JITAI guardrails, EMA calibration, and sleep anchors |
| UX1 | YouTube UX psychology video transcript (UX Peak channel) | Secondary UX source | 2026-12-20 | Six UX principles; unverified video percentages dropped and each principle checked against primary papers |
| P1 | OWASP Application Security Verification Standard (ASVS) and MASVS | Security standard | 2026-12-21 | Baseline Web/PWA L1 security headers, XSS defense, and Capacitor WebView/storage hygiene |
| P2 | Philippine Data Privacy Act (Republic Act No. 10173) | Legal requirement | 2012 | Privacy by default, transparent notice, export, and deletion rights (assumes Philippines first launch; see A5) |
| P3 | iOS Safari PWA and WebKit storage behavior | Platform policy | 2026-12-21 | 7-day ITP storage eviction in regular Safari tabs vs. standalone Home Screen persistence; no background alarm service workers |
| P4 | Free Apple ID sideloading constraints (AltStore / SideStore / Sideloadly) | Platform policy | 2026-12-21 | 7-day refresh cycle, 3-app cap, and stripped custom App Group entitlements (blocks WidgetKit data sharing on free Apple IDs) |
| P5 | Capacitor and Dexie.js documentation | Technical docs | 2026-12-21 | Wrapping a Vite PWA into an iOS Xcode project for unsigned GitHub Actions `.ipa` builds; offline IndexedDB schema migrations |
| I1-I5 | Planned student interviews (3-5 college students across iPhone and Android, `EN-06`) | Primary interviews (planned) | TBD | Interviewer: sire; will test assumptions A1, A2, A3, A4, and A5 early in R1 |

## 2. From evidence to needs

| ID | Source | What the evidence says | Underlying need | Requirement idea | Type |
|---|---|---|---|---|---|
| F1 | L (Sirois & Pychyl, 2013; Zimmerman, 2002) | Procrastination is short-term mood repair to avoid aversive tasks, and guilt triggers inaction inertia. Self-regulated learners cycle through forethought, performance, and self-reflection. | A calm task system that lowers initiation dread instead of punishing missed plans. | Zero red overdue walls or streak counters; neutral Nightly Reset; 15m starter sprint for heavy tasks. | F |
| F2 | L (Iyengar & Lepper, 2000), B1 | In a college essay study (N=193), 74% completed the assignment under limited choice compared with 60% under extensive choice; B1 also notes Hick's Law. | A narrow set of next actions so students do not stall on a long list. | Hide the full backlog by default and cap the Now screen at 1-3 ranked cards. | F |
| F3 | L (Steel & Konig, 2006; Steel, 2007) | Motivation drops sharply with deadline delay and impulsiveness, and 80%-95% of college students procrastinate. | Concrete near-term milestones and tiny starting steps that raise expectancy. | Split big exams and projects into dated sessions and show a First 2-Minute Action on every card. | F |
| F4 | L (Gollwitzer & Sheeran, 2006) | A meta-analysis of 94 tests (>8,000 participants) found if-then situational plans raised goal attainment (d = 0.65). | Recommendations tied to the student's current energy, device, location, and time window. | Energy and context check-in bar paired with an automatic gap finder and physical starter cue. | F |
| F5 | L (Buehler, Griffin, & Ross, 1994) | Students finished 68% of past projects late, and only 29.7%-43.6% finished within their predicted time. | Realistic duration estimates that adjust to how long a student's courses actually take. | Per-course EMA duration calibrator updated from completed and partial focus logs. | F |
| F6 | L (Cepeda et al., 2006) | A meta-analysis of 317 experiments found spaced study across days beat massed cramming. | Automatic spacing of large exams and projects across available days before the deadline. | Auto-chunk goals over 60m into 30-45m sessions with a CSP cap of 1-2 sessions per goal per day. | F |
| F7 | L (Albulescu et al., 2022; Okano et al., 2019; Nahum-Shani et al., 2018) | Micro-breaks over 10m restore performance after depleting work; sleep duration, quality, and consistency accounted for 24.44% of college grade variance; JITAI systems trigger support when vulnerability is high. | Automatic rest and bedtime boundaries that stop late-night cramming and burnout. | Inject a 10-15m recovery break after 45-60m of high-focus work and suppress high-focus study within 60m of bedtime. | F |
| F8 | L (Wittmann et al., 2006; Hu et al., 2026) | Irregular wake times worsen mood and grades; cognitive judgment lags for 15+ minutes after waking due to sleep inertia. | A consistent wake window and a zero-decision wake-up screen. | Schedule-aware anchor wake alarm with early-class social-jetlag warning and read-only Morning Glance. | F |
| F9 | L (Masicampo & Baumeister, 2011) | Unplanned personal errands cause intrusive Zeigarnik thoughts during study, while making a concrete plan stops the interference. | One capture inbox for both academic tasks and daily errands, routed away from peak study hours. | Unified Study and Life/Errand capture with domain bonuses that route errands into low-energy or transition gaps. | F |
| F10 | L (Chang et al., 2015; Samani & Heath, 2018; Nahum-Shani et al., 2018) | A 20m moderate exercise bout (plus 10m warm-up and cooldown) sits at the cognitive sweet spot, and a 10m aerobic bout also improves attention control. | Context-aware movement prompts sized to the student's actual location and free window. | Optional 10m Campus Walk card for 15m+ campus gaps and 35m Home Workout card for 40m+ home gaps when energy is low. | F |
| F11 | L (Horvitz, 1999), B1 | Mixed-initiative interfaces must preserve user control and keep rejection cost low; B1 cites mobile card swipe guidance for small sets with clear indicators. | Fast dismissal and obvious card navigation without trapping the student in an algorithm's guess. | Horizontal swipe capped at 3 cards with pagination dots, peeking edge, and 1-tap Not Now snooze. | Q |
| F12 | B1 (Section 2), P3, P4, P5 | Shipping a paid App Store native binary costs $99/year and excludes Android students, while free-Apple-ID sideloading strips App Groups needed by WidgetKit. A public PWA reaches iPhone, Android, and laptop students for $0, and Capacitor wraps the same app into an unsigned `.ipa` for personal iPhone sideloading. | Zero-cost cross-device public distribution plus a personal installable iPhone package built from Linux. | Build PulsePlan in Vite + React + TypeScript + `vite-plugin-pwa` for public launch, and wrap with Capacitor + GitHub Actions `macos-latest` (`CODE_SIGNING_ALLOWED=NO`) for a personal sideloaded `.ipa`; defer paid native alarms and widgets to Later. | C |
| F13 | B1 (Section 2), P5 | Campus buildings and dorms frequently have Wi-Fi dead zones where server-dependent planners stall. | Instant triage, scheduling, and feasibility checks with zero backend dependency. | Offline-first IndexedDB storage (`Dexie.js`) + Service Worker caching static assets with on-device gap finder, triage scorer, EMA calibrator, and Web Worker CSP checker. | Q |
| F14 | UX1, Johnson & Goldstein (2003) | People treat preselected defaults as implicit recommendations, reducing decision fatigue on blank forms. | Setup and task entry that let students scan and adjust instead of filling blank fields from scratch. | Prefilled defaults in sleep onboarding (23:30 bedtime, 07:00-07:45 wake) and Quick Capture (study, 30m, medium). | Q |
| F15 | UX1, Nunes & Dreze (2006) | Endowed progress increases completion rates when people see they have already made headway toward a finish line. | An onboarding flow that acknowledges real progress from step one without inventing fake steps. | Multi-step onboarding progress indicator that checks off completed sleep anchors ("Step 2 of 3") and never starts at 0%. | Q |
| F16 | UX1, Cialdini (2021) | Giving useful output before asking for commitment raises trust and retention compared with gating value behind a wall. | Immediate first recommendation before asking for full timetable entry or an optional sync account. | Zero login wall in v1; land on a live Now card in under 60 seconds; defer full timetable entry and cloud accounts. | C |
| F17 | UX1, Norton, Mochon, & Ariely (2012) | People value plans and artifacts more when they actively shape them (the IKEA effect). | Light personal ownership during capture without adding form bloat. | Let students write their own First 2-Minute Action and choose course colors during capture and course setup. | F |
| F18 | UX1, Kahneman & Tversky (1979) | Loss framing is psychologically stronger than equivalent gain framing, which makes threat copy manipulative when applied to anxious procrastinators. | Strict guardrails preventing guilt or threat copy from undermining the anti-guilt core thesis (F1). | Reject loss-framed copy for tasks, deadlines, and missed sessions; permit neutral data-safety wording only for backup and erase flows. | C |
| F19 | UX1 | People judge numbers relative to the anchor shown beside them (contrast effect). | Honest visual framing that makes intimidating workloads feel manageable without trickery. | Show starter sprints relative to the full goal ("15m of 6h") and CSP overflow relative to the 48-72h window. | Q |
| F20 | P2 (RA 10173) | Class schedules, sleep windows, task titles, and campus/home location tags reveal daily routines and qualify as personal data. | Local-first privacy by default, plain disclosure, and full user control to export or erase records. | In-app privacy notice, full data erase, JSON data export, and zero hidden data collection in v1. | C |
| F21 | B1, P1 (OWASP ASVS) | Browser tabs, open laptop screens, and notifications sit visible to classmates in libraries and lecture halls, exposing personal task titles and errands. | Safe bystander masking that hides personal titles unless the student reveals them. | Classroom privacy mode enabled by default: generic tab title (`PulsePlan`), 1-tap "Hide titles" toggle, and masked notification text. | Q |
| F22 | P3 (iOS Safari PWA), P4 | PWAs cannot ring locked-screen audio alarms when closed, and immediate browser install or notification popups drive drop-off. | Honest wake-time guidance using the phone's Clock app plus non-nagging install prompts. | Wake-time advisor with Clock handoff (`US-15`), non-nagging Home Screen install guide (`SEC-06`), and true native OS alarms deferred to Later. | C |
| F23 | P1 (OWASP ASVS), P2 (RA 10173) | Public web/PWA publishing requires a hosted privacy policy (`/privacy`), strict HTTP security headers, and plain RA 10173 disclosure. | Ship-ready web privacy and security baseline before sharing the public URL with classmates. | Hosted `/privacy` policy, strict HTTP headers (`Content-Security-Policy`, `X-Content-Type-Options`, `Referrer-Policy`), and RA 10173 notice. | C |
| F24 | P1 (OWASP ASVS), P3 (WebKit storage) | Regular Safari tabs evict IndexedDB after 7 days of inactivity, and web apps face DOM-XSS and third-party CDN tracking risks. | Durable standalone storage, portable backups, and strict client-side isolation. | Standalone Home Screen install + `navigator.storage.persist()` (`SEC-01`), mandatory JSON backup export and restore (`SEC-04`), self-hosted assets with `connect-src 'none'`, and zero `dangerouslySetInnerHTML`. | Q |
| F25 | P1 (OWASP ASVS), B1 | Imported `.ics` calendar files and timetable photos come from external sources and can carry HTML/script payloads or oversized files. | Bounded client-side parsing with markup stripping so external files cannot cause XSS or crash the browser. | Strict `.ics` file size and event caps with HTML/markup stripping (`US-22`), plus deferred on-device-only OCR (`US-23`). | Q |

### UX video: what we use and what we reject

| Principle | Decision | Where applied |
|---|---|---|
| Smart defaults | Applied | `US-01` (sleep anchor defaults), `US-03` (Quick Capture defaults) |
| Goal gradient / endowed progress | Adapted (real completed steps only, no fake stamps) | `US-02` (onboarding progress checks off real sleep anchor step) |
| Reciprocity | Applied | `US-02` (live recommendation first, zero account wall, full timetable deferred) |
| IKEA / endowment effect | Applied | `US-03` (user-authored First 2-Minute Action and custom course colors) |
| Loss aversion / threat framing | Rejected for tasks (conflicts with F1) | `NFR-10` (banned in task UI; neutral wording allowed only for backup/erase) |
| Contrast effect | Applied to honest workload copy | `US-04` ("35m of 3h 30m"), `US-18` (overflow relative to 48-72h window) |

The video is useful for onboarding and task capture, where blank screens and upfront walls cause early drop-off. Because the video comes from a conversion-focused SaaS channel, its persuasion tactics cannot be copied wholesale into a student study tool. Smart defaults, reciprocity, light ownership, and relative framing fit PulsePlan's low-friction design directly, and endowed progress works once we count real steps and skip fake stamps. Loss aversion fails the core thesis in F1: threatening a student who already avoids a heavy assignment increases guilt and pushes them away from opening the app. We also dropped the video's unsourced statistics (such as "70-90% never change defaults" and "+2,000% free sample lift") and grounded each kept principle in primary research instead.

### Assumption log

| ID | Assumption | Risk if wrong (High/Medium/Low) | How we will check it |
|---|---|---|---|
| A1 | Students will finish a sub-60-second onboarding flow and tap energy/context check-ins several times per day. | High | Track onboarding completion time in 5-student usability tests and daily check-in counts during the R3 campus PWA beta. |
| A2 | The weighted triage formula (0.45 urgency, 0.30 energy, 0.15 time fit, 0.10 priority) produces top cards that students accept. | High | Measure `started` vs. `snoozed` ratios in beta exports (`US-25`); target is `started` >= 40% of shown first cards. |
| A3 | Students accept setting their phone's built-in Clock alarm from PulsePlan's wake-time advisor (`US-15`) and adding the PWA to their Home Screen for storage persistence, and GitHub Actions `macos-latest` compiles a sideloadable Capacitor unsigned `.ipa` cleanly for `sire`. | High | Validate Clock handoff and Home Screen install acceptance in `EN-06` interviews and run the `EN-04` Capacitor `.ipa` pipeline in R2. |
| A4 | Students accept a single-device, offline-only PWA v1 (backed by JSON export/restore) with no cloud sync yet. | Medium | Ask during `EN-06` student interviews (both Android and iPhone students) and confirm in the R3 beta survey. |
| A5 | The initial release launches in the Philippines, making Republic Act No. 10173 the baseline privacy law. | Low | Confirm target launch region before publishing `/privacy` in `SEC-07`. |
| A6 | Solo developer (`sire`) sustains about 4 focused dev-days per week across a 33-week reference horizon (132 dev-days total) under Continuous Kanban + 3 GitHub Milestones. | High | Track actual weekly throughput during R1 alongside CS coursework and defer Should-haves if real pace is lower. |
| A7 | On-device OCR (`US-23`) can parse real university timetable screenshots accurately enough to save time over manual entry. | Medium | Run a time-boxed OCR accuracy test on 10 real student timetables before splitting and scheduling `US-23`. |

## 3. User stories

Sizes use focused engineering effort: `S` is roughly 2 dev-days, `M` is roughly 4 dev-days, and `L` is over 6 dev-days. Any `L` item must be split before entering a sprint.

### Functional user stories

| ID | User story | Source finding(s) | Epic | INVEST check |
|---|---|---|---|---|
| US-01 | As a new college student, I want to set my target bedtime and wake window starting from prefilled defaults, so that I can finish sleep setup in seconds without facing a blank form. | F7, F8, F14 | E1 Onboarding | Yes |
| US-02 | As a new college student, I want to add today's next class (optional) and 1-2 real tasks with my sleep step already checked off, so that I reach a live recommendation in under 60 seconds with no login wall. | F15, F16 | E1 Onboarding | Yes |
| US-03 | As a busy student, I want to capture a study task or life errand through a fast `+` form with smart defaults, a First 2-Minute Action, and a Feels Heavy toggle, so that mental clutter gets out of my head immediately. | F1, F3, F9, F14, F17 | E2 Capture & planning | Yes |
| US-04 | As a student facing a major exam or project, I want goals longer than 60 minutes to split into 30-45 minute spaced sessions across available days, so that I start early instead of cramming the night before. | F3, F6, F19 | E2 Capture & planning | Yes |
| US-05 | As a student with a fixed class routine, I want to enter my weekly classes, workouts, org meetings, and personal blocks, so that the app knows when I am genuinely free. | F4, F13 | E2 Capture & planning | Yes |
| US-06 | As a student between classes, I want to tap my current energy and context while seeing my auto-computed free gap, so that recommendations match what I can actually do right now. | F4, F13 | E3 Now triage | Yes |
| US-07 | As an overwhelmed student, I want the Now screen to show at most 3 ranked, swipeable cards with calibrated times and First 2-Minute Actions, so that I pick one move without choice overload. | F2, F3, F4, F11, F13 | E3 Now triage | Yes |
| US-08 | As a student prone to late-night burnout, I want the Now screen to inject a recovery break after 45 minutes of high-focus work and suppress high-focus study within 60 minutes of bedtime, so that I protect sleep and attention. | F7, F11 | E3 Now triage | Yes |
| US-09 | As a low-energy student, I want an optional movement card sized to my location and free gap (10m campus walk or 35m home workout), so that I can reset focus without digging through fitness apps. | F10, F11 | E3 Now triage | Yes |
| US-10 | As a student triaging my day, I want bottom thumb-zone buttons for Start, Done, and Not Now (2h snooze) with quick undo, so that acting on or deferring a card takes one tap. | F1, F11 | E3 Now triage | Yes |
| US-11 | As a student starting a study block, I want a distraction-free focus timer that survives backgrounding and lets me log partial progress, so that unfinished work still counts and trains my duration estimates. | F1, F5 | E4 Focus & recovery | Yes |
| US-12 | As a student whose professor just canceled or moved class, I want a 1-tap exception sheet on the class pill, so that my free gap and Now cards update immediately. | F4, F13 | E5 Schedule changes | Yes |
| US-13 | As a student whose instructor extended a deadline, I want to push a task's due date from its card, so that urgency and 72-hour feasibility recalculate right away. | F3, F13 | E5 Schedule changes | Yes |
| US-14 | As a student planning my week, I want vertical Backlog and Weekly Schedule screens to inspect, unsnooze, or edit tasks and fixed blocks, so that I keep full visibility without cluttering the Now screen. | F2, F11 | E2 Capture & planning | Yes |
| US-15 | As a student protecting my sleep schedule in a PWA, I want a wake-time advisor that computes tomorrow's recommended alarm time inside my anchor window and gives a fast Clock handoff (plus optional `.ics` / Shortcuts helper), so that I set an accurate alarm without relying on unreliable background browser audio. | F8, F12, F22 | E6 Sleep & morning | Yes |
| US-16 | As a student with occasional early lectures, I want the wake-time advisor to pull earlier only when an early class requires it and warn me if my wake time swings past 60 minutes, so that I notice social jetlag before it builds. | F8 | E6 Sleep & morning | Yes |
| US-17 | As a groggy student opening PulsePlan for the first time in my morning wake window, I want a calm, read-only Morning Glance showing my first class with commute buffer and priority count, so that I do not face decisions during sleep inertia. | F8 | E6 Sleep & morning | Yes |
| US-18 | As a student juggling multiple deadlines, I want a silent 72-hour feasibility check running in a Web Worker that shows one calm banner only when my next 48-72 hours are overbooked, so that I spot deadline cliffs early without freezing the UI. | F6, F13, F19 | E7 Feasibility & calibration | Yes |
| US-19 | As a student who regularly underestimates homework time, I want each course's task durations to calibrate automatically via an EMA multiplier from my actual logged minutes, so that future gap fits get more accurate. | F5 | E7 Feasibility & calibration | Yes |
| US-20 | As a student winding down for bed, I want a 2-minute Nightly Reset that shows today's completed count, lets me roll or shrink unfinished tasks, and records a 1-tap reflection without streaks or guilt, so that I close the day calmly. | F1, F7 | E8 Reflection | Yes |
| US-21 | As a student on a paid future native release, I want Home Screen and Lock Screen widgets (WidgetKit / Android Glance) displaying my top next move plus 1-tap Quick Capture and Class Canceled actions, so that I act without opening the full app. | F12, F21 | E9 Widgets & notifications | No, split before sprint |
| US-22 | As a student with a university calendar export, I want to import my weekly classes from a local `.ics` file, so that I do not have to type every lecture manually. | F16, F25 | E2 Capture & planning | Yes |
| US-23 | As a student with only a screenshot of my timetable, I want on-device photo OCR to draft my weekly classes for review, so that setup stays fast without sending my schedule image to a server. | F16, F25 | E2 Capture & planning | No, split before sprint |
| US-24 | As a student who shares or lends my device, I want an optional PIN, WebAuthn, or Capacitor biometric app lock, so that nobody else can open my schedule and personal errands. | F20, F24 | E10 Privacy & security | Yes |
| US-25 | As a beta student participant, I want an explicit consent screen and an anonymized research export stripped of titles and free text, so that I can help test the app without exposing personal details. | F20, F23 | E11 Ship readiness | Yes |

### Security and privacy stories

| ID | User story | Source finding(s) | Epic | INVEST check |
|---|---|---|---|---|
| SEC-01 | As a privacy-conscious student, I want the PWA to request persistent browser storage, guide Home Screen installation to avoid Safari's 7-day purge, and ship strict HTTP security headers (`Content-Security-Policy` with `connect-src 'none'`), so that my schedule stays intact and isolated from outside scripts. | F20, F23, F24 | E10 Privacy & security | Yes |
| SEC-02 | As a privacy-conscious student, I want production builds to keep task titles, course names, and reflections out of console logs and make zero outbound network requests after initial asset caching, so that my personal routine never leaks off-device. | F13, F20, F24 | E10 Privacy & security | Yes |
| SEC-03 | As a privacy-conscious student, I want a two-step Erase All Data control in Settings that wipes IndexedDB (Dexie), `localStorage`, and Service Worker caches, so that I can remove all traces of my data at any time. | F20 | E10 Privacy & security | Yes |
| SEC-04 | As a privacy-conscious student, I want to export all of my local tasks, schedule blocks, and reflections as a schema-versioned JSON backup and restore from that file, so that I own my data and can recover if Safari clears browser storage. | F18, F20, F24 | E10 Privacy & security | Yes |
| SEC-05 | As a privacy-conscious student studying in classrooms or libraries, I want Classroom Privacy Mode ON by default with a generic browser tab title (`PulsePlan`), a 1-tap "Hide titles" toggle, and masked notification text, so that bystanders glancing at my screen do not read personal errands. | F21 | E10 Privacy & security | Yes |
| SEC-06 | As a privacy-conscious student, I want browser permissions and Home Screen install prompts shown only at the right moment with plain explanations and working fallbacks, so that the app never nags me on first visit. | F22 | E10 Privacy & security | Yes |
| SEC-07 | As a privacy-conscious student opening PulsePlan online, I want a hosted `/privacy` policy and in-app RA 10173 notice explaining browser-local storage, Safari 7-day eviction vs. Home Screen persistence, export/erase rights, and beta consent, so that I know how my data is handled before using it. | F20, F23 | E11 Ship readiness | Yes |
| SEC-08 | As a privacy-conscious student using the public PWA or personal `.ipa`, I want production releases audited against OWASP ASVS L1 (HTTP headers, zero DOM-XSS sinks, self-hosted fonts, clean `npm audit`) and a secret-free GitHub Actions unsigned `.ipa` workflow, so that releases avoid preventable vulnerabilities. | F23, F24 | E11 Ship readiness | Yes |

### Engineering and discovery enablers

| ID | Story | Source finding(s) | Epic | INVEST check |
|---|---|---|---|---|
| EN-01 | As the solo developer, I want to scaffold the Vite + React + strict TypeScript + `vite-plugin-pwa` project with Vitest engine tests and write `ADR-001` recording the $0 PWA-first + Capacitor unsigned `.ipa` decision, so that development starts on Linux with instant browser and phone testing. | F12, F13, P5 | E0 Foundations | Yes |
| EN-02 | As the solo developer, I want GitHub repository setup, branch ruleset on `main`, CI (`ESLint`, `tsc --noEmit`, Vitest, `npm audit`, secret scan, PWA production build check), and `.github/PULL_REQUEST_TEMPLATE.md`, so that every PR is verified before merge. | F24 | E0 Foundations | Yes |
| EN-03 | As the solo developer, I want the offline IndexedDB (`Dexie.js`) 9-table schema and 4 compound indexes from blueprint Section 6, versioned migrations with backup-before-upgrade safety, UTC ISO-8601 handling, and a weekly-to-dated 72h fixed-block expander, so that all three algorithm layers share clean data contracts. | F13, B1, P5 | E0 Foundations | Yes |
| EN-04 | As the solo developer, I want a Capacitor iOS wrapper and a GitHub Actions `macos-latest` workflow that builds an unsigned `.ipa` (`CODE_SIGNING_ALLOWED=NO`) for sideloading via SideStore/AltStore/Sideloadly onto my iPhone for $0, so that I can daily-drive PulsePlan natively alongside the public PWA. | F12, P4, P5, A3 | E0 Foundations | Yes |
| EN-05 | As the solo developer, I want a lightweight STRIDE threat model and data inventory covering IndexedDB, DOM-XSS and `.ics` parsing, HTTP CSP headers, third-party asset leakage, and Capacitor WebView/sideloaded `.ipa` boundaries, so that security controls are documented before coding storage or parsers. | F20, F24, F25 | E0 Foundations | Yes |
| EN-06 | As the solo developer, I want to interview 3-5 college students across Android and iPhone about study triage, Clock-app wake handoffs, offline PWA usage, and privacy expectations, so that core assumptions rest on real student feedback. | A1, A2, A3, A4, A5 | E0 Foundations | Yes |
| EN-07 | As the solo developer, I want opt-in error reporting with strict PII scrubbing (OFF by default, keeping CSP `connect-src 'none'` when OFF), so that beta issues can be diagnosed without collecting task titles or user routines. | F20, F23 | E11 Ship readiness | Yes |
| EN-08 | As the solo developer, I want a web and mobile PWA accessibility pass covering WCAG AA contrast, keyboard navigation, ARIA labels, `>= 44px` touch targets, and 200% browser zoom/text scaling, so that PulsePlan works cleanly across phones and laptops. | F11, F23 | E11 Ship readiness | Yes |

### Epics and how we split them

| Epic | Split into | How we split it |
|---|---|---|
| E0 Foundations | EN-01, EN-02, EN-03, EN-04, EN-05, EN-06 | By technical risk, data contract, security review, and user research stream |
| E1 Onboarding | US-01, US-02 | By onboarding step (sleep anchor defaults vs. first context and immediate Now drop-in) |
| E2 Capture & planning | US-03, US-04, US-05, US-14, US-22, US-23 | By input source and complexity (quick capture, auto-chunking, manual blocks, list views, `.ics` import, OCR) |
| E3 Now triage | US-06, US-07, US-08, US-09, US-10 | By workflow step and rule type (check-in bar, scoring deck, bedtime/break guardrails, movement cards, card actions) |
| E4 Focus & recovery | US-11 | Single focused execution timer and partial-progress logging loop |
| E5 Schedule changes | US-12, US-13 | By entity changed (fixed class block exception vs. task deadline shift) |
| E6 Sleep & morning | US-15, US-16, US-17 | By responsibility (reliable OS alarm firing, early-class jetlag logic, read-only wake screen) |
| E7 Feasibility & calibration | US-18, US-19 | By algorithm layer (Layer 3a 72h CSP deadline-cliff detector vs. Layer 3b EMA duration calibrator) |
| E8 Reflection | US-20 | Single end-of-day Nightly Reset and adaptive blocker reflection flow |
| E9 Widgets & notifications | US-21 | Native Home Screen and Lock Screen surface reading the top triage move |
| E10 Privacy & security | SEC-01, SEC-02, SEC-03, SEC-04, SEC-05, SEC-06, US-24 | By threat surface and RA 10173 right (storage, logs/network, erase, export/restore, classroom masking, permissions, app lock) |
| E11 Ship readiness | SEC-07, SEC-08, US-25, EN-07, EN-08 | By pre-release gate (privacy disclosures, ASVS hardening, beta consent export, error telemetry, accessibility) |

### Stories we rewrote

1. Before: As a student, I want a Now screen that checks my energy, computes free gaps, ranks tasks, injects breaks or workouts, and lets me start or snooze cards.

   After: Split into five independent stories: `US-06` (check-in bar and gap badge), `US-07` (3-card ranked deck), `US-08` (bedtime and recovery guardrails), `US-09` (movement reset cards), and `US-10` (Start, Done, and Not Now actions).

   Reason: The original story was size `L`, combined four separate UI and algorithm rules, and could not be tested or finished cleanly in one sprint slice. Splitting by workflow step keeps every piece `S` or `M` and lets Sprint 1 ship the core deck before Sprint 2 adds bedtime and movement guardrails.

2. Before: As a student, I want a smart wake-up alarm that handles my early classes, warns me about social jetlag, and shows a Morning Glance.

   After: Split into `US-15` (reliable anchor wake alarm), `US-16` (early-class pull and 60-minute social-jetlag warning), and `US-17` (read-only Morning Glance).

   Reason: Reliable native alarm delivery on locked phones is an OS-integration risk (`US-15`), while early-class shift math (`US-16`) and the wake-up UI (`US-17`) can be tested independently. Splitting them prevents platform bugs from blocking Morning Glance UI work.

3. Before: As a student, I want overdue task alerts at night so that I feel pressured to finish what I missed.

   After: Rewritten as `US-20` (2-minute Nightly Reset with completed count, 1-tap `Roll +24h` or `Shrink to 15m`, and neutral reflection).

   Reason: Guilt-based overdue alerts conflict with `F1` (Sirois & Pychyl, 2013) and `F18` (rejected loss framing). The rewritten story gives the student a neutral reset and a concrete next action instead of an avoidance trigger.

4. Before: Paid native iOS-first plan (Expo + EAS Build + $99/year Apple Developer Program + iOS-only AlarmKit and WidgetKit).

   After: Re-baselined `EN-01`, `EN-03`, `EN-04`, `US-15`, `US-21`, and `SEC-01`..`SEC-08` to a $0 PWA-first build (Vite + React + TypeScript + Dexie.js IndexedDB) for public publishing across iPhone, Android, and laptops, paired with a Capacitor unsigned `.ipa` via GitHub Actions `macos-latest` for `sire`'s personal iPhone sideloading. `US-15` became an honest wake-time advisor + Clock handoff, `US-21` moved to `Later`, and `SEC-04` (JSON export/restore) moved to Must-have.

   Reason: Keeping the project $0 removes the $99/year Apple Developer gate and opens public beta access to Android and laptop classmates immediately. Because PWAs cannot fire locked-screen alarms and free Apple IDs strip WidgetKit App Group entitlements, deferring native alarms and widgets avoids broken half-solutions while `SEC-04` mitigates Safari storage eviction.

## 4. Acceptance criteria

### US-01: Sleep anchor setup with prefilled defaults (Must-have)

Acceptance criteria:

- [ ] The sleep setup screen opens with prefilled defaults: target bedtime `23:30`, earliest wake `07:00`, latest wake `07:45`, and commute buffer `25` minutes.
- [ ] The wake window width (`anchor_wake_latest - anchor_wake_earliest`) is constrained to 15-120 minutes, and saving writes one row (`id = 1`) to `user_settings`.
- [ ] If the computed sleep opportunity between target bedtime and earliest wake is under 6 hours, the screen displays a calm, non-blocking note without medical claims and still allows saving.
- [ ] (unhappy) When the student sets latest wake earlier than earliest wake or sets a wake window outside 15-120 minutes, the app blocks saving and shows an inline validation message beside the wake picker.

Scenario 1: Normal case
```gherkin
Given a new student opens PulsePlan for the first time
When they accept the prefilled bedtime "23:30" and wake window "07:00-07:45" and tap "Continue"
Then user_settings stores target_bedtime="23:30", anchor_wake_earliest="07:00", anchor_wake_latest="07:45", and advances to Step 2
```

Scenario 2: Unhappy path
```gherkin
Given a new student is on the sleep anchor setup screen
When they set earliest wake to "08:00" and latest wake to "07:30" and tap "Continue"
Then the app blocks progression and shows "Latest wake time must be at least 15 minutes after earliest wake time"
```

### US-02: Onboarding first context and immediate Now screen (Must-have)

Acceptance criteria:

- [ ] The screen shows a progress header reading `Step 2 of 3` with Step 1 (`Sleep anchors`) checked off as a real completed step; onboarding never starts at `0%`.
- [ ] The student can add today's next class (optional, skippable) and 1-2 tasks, then land directly on the live Now screen with no login or account wall; median onboarding time is `<= 60` seconds in a 5-student usability test.
- [ ] Full weekly timetable entry is deferred until after the student finishes their first focus block.
- [ ] (unhappy) When the student skips both today's class and initial tasks, the Now screen displays one calm starter card ("Add one thing on your mind") with a direct `+` action and never renders a blank screen.

Scenario 1: Normal case
```gherkin
Given a student has completed Step 1 (Sleep anchors)
When they see "Step 2 of 3" with Step 1 checked, skip adding a class, enter "Read CS201 Chapter 4", and tap "See my next move"
Then onboarding_completed is set to 1 and the Now screen opens immediately with "Read CS201 Chapter 4" as Card 1
```

Scenario 2: Unhappy path
```gherkin
Given a student is on Step 2 of onboarding
When they tap "Skip for now" without entering any class or task
Then the Now screen opens with a single calm starter card reading "Add one thing on your mind" and a button to open Quick Capture
```

### US-03: Unified Quick Capture for study tasks and errands (Must-have)

Acceptance criteria:

- [ ] Tapping `+` opens a capture sheet with prefilled defaults: domain `study`, duration `30` minutes, energy `medium`, context `any`, and priority `medium`.
- [ ] The form accepts a title of 1-120 characters, duration of 5-600 minutes, optional course selector with user-chosen course color, optional `First 2-Minute Action` text, and optional `Feels Heavy` toggle, and saves locally while offline.
- [ ] Newly saved tasks persist to `tasks` with `remaining_minutes = est_minutes` and become eligible on the Now screen immediately.
- [ ] (unhappy) When the student leaves the title blank or whitespace-only, the Save button stays disabled and displays "Add a title".

Scenario 1: Normal case
```gherkin
Given the device is in airplane mode and the student taps the "+" Quick Capture button
When they enter title "Submit scholarship form", switch domain to "Life / Errand", enter First 2-Minute Action "Open the registrar portal", and tap "Save"
Then a new open errand task is saved in IndexedDB (Dexie) with default 30m duration and appears in the candidate pool without network access
```

Scenario 2: Unhappy path
```gherkin
Given the student has opened Quick Capture
When they leave the title field empty and tap "Save"
Then the form does not submit, the Save button remains disabled, and "Add a title" is shown inline
```

### US-04: Spaced exam and project auto-chunking (Must-have)

Acceptance criteria:

- [ ] When a student creates a goal with `goal_type` in `('exam', 'project')` and `total_est_minutes > 60`, the system inserts a `goals` record and splits it into `k = ceil(total_est_minutes / 35)` child `tasks` rows linked by `parent_goal_id`, with target dates spread across `[today, due_date - 1 day]` and at most 2 sessions per goal per calendar day.
- [ ] For a 210-minute exam due in 7 days, the system generates 6 sessions of 35 minutes each (`Session 1 of 6` through `Session 6 of 6`).
- [ ] The Now screen surfaces only the next uncompleted session for that goal, displaying its session progress and contrast label (for example, `Session 2 of 6` and `35m of 3h 30m`).
- [ ] (unhappy) When the student picks a due date in the past, the app blocks saving with an inline error; when too few days remain to limit the goal to 1 session per day, the app shows "Not enough days to space these; some days get 2 sessions" and allows saving.

Scenario 1: Normal case
```gherkin
Given today is 2026-12-20 and a student creates an Exam goal "Algorithms Midterm" with total_est_minutes=210 due on 2026-12-27
When they tap "Save Goal"
Then the app creates 1 goals row and 6 child tasks of 35m spaced across 2026-12-20 through 2026-12-26, and Now shows only "Algorithms Midterm - Session 1 of 6" with "35m of 3h 30m"
```

Scenario 2: Unhappy path
```gherkin
Given today is 2026-12-20 and a student creates a Project goal with due date 2026-12-19
When they tap "Save Goal"
Then the app blocks submission and displays "Due date must be today or later"
```

### US-05: Weekly fixed blocks entry (Must-have)

Acceptance criteria:

- [ ] The student can create, edit, and toggle active weekly `fixed_blocks` with title, `block_type` (`class`, `workout`, `org`, `personal`), `day_of_week` (`0-6`), `start_time`, `end_time`, and `location_tag` (`campus`, `home`, `other`).
- [ ] Saving a fixed block updates the current day's free gaps immediately without restarting the app.
- [ ] Overlapping fixed blocks are allowed with an inline notice ("Overlaps an existing block; free gaps will merge them"), and Layer 1 merges them cleanly.
- [ ] (unhappy) When `end_time <= start_time`, the form blocks saving and shows "End time must be after start time".

Scenario 1: Normal case
```gherkin
Given a student is on the Weekly Schedule editor
When they add "CS215 Lecture" on Monday from 10:00 to 11:30 with block_type "class" and location_tag "campus" and tap "Save"
Then fixed_blocks stores the new active record and Monday's gap calculation excludes 10:00-11:30
```

Scenario 2: Unhappy path
```gherkin
Given a student is adding a fixed block on Tuesday
When they set start_time to "14:00" and end_time to "13:30" and tap "Save"
Then the form prevents saving and displays "End time must be after start time"
```

### US-06: Energy and context check-in bar with auto gap badge (Must-have)

Acceptance criteria:

- [ ] The top strip of the Now screen provides energy pills (`Low Battery`, `Medium`, `High Focus`), context chips (`Campus`, `Home`, `Phone Only`, `Laptop`), and an auto-computed gap badge formatted as `<N>m free until <Block>` (for example, `45m free until CS215`).
- [ ] Tapping the gap badge lets the student override the available minutes manually for the current check-in session; when no fixed blocks remain today, the badge counts remaining minutes until `target_bedtime`.
- [ ] Every check-in change writes a row to `triage_sessions` and triggers a card refresh within 200 ms p95 (`NFR-01`).
- [ ] (unhappy) When the computed free gap before the next fixed block is under 10 minutes, the badge displays "No usable gap" and restricts suggestions to items or errands taking 10 minutes or less.

Scenario 1: Normal case
```gherkin
Given it is 09:15, the next active class "CS215" starts at 10:00, and the student opens the Now screen
When they tap "Medium" energy and "Campus" context
Then the gap badge reads "45m free until CS215", a triage_sessions row is logged with available_minutes=45, and the card deck updates within 200 ms
```

Scenario 2: Unhappy path
```gherkin
Given it is 09:53 and "CS215" starts at 10:00 (7 minutes away)
When the student opens the Now screen
Then the gap badge reads "No usable gap" and no 30-minute study sessions are shown in the card deck
```

### US-07: Anti-dashboard Now screen with up to 3 ranked cards (Must-have)

Acceptance criteria:

- [ ] The triage engine hard-filters tasks with `status != 'open'`, `snoozed_until > now`, or incompatible `context_tag`, then scores surviving tasks with `S = 0.45*U + 0.30*E + 0.15*T + 0.10*P + B_domain`, where time fit uses `T = min(remaining, gap) / max(remaining, gap)` so tasks longer than the gap do not receive a full 1.0 time-fit score.
- [ ] Any surviving top task with `is_heavy = 1` or `calibrated_remaining_mins > gap` is wrapped as a `15-20m Starter Sprint` card displaying its `First 2-Minute Action` and calibrated duration.
- [ ] The Now deck displays at most 3 full-screen horizontally swipeable cards with a visible peeking edge of Card 2 and pagination dots (`1 of 3`).
- [ ] (unhappy) When zero tasks pass hard filtering, the deck renders one calm empty card ("Nothing fits this gap right now") with a `+` capture button and never uses red overdue styling.

Scenario 1: Normal case
```gherkin
Given 6 open tasks match the student's current "Laptop" context and 40m free gap
When the student opens the Now screen
Then the engine ranks all 6 candidates using T = min(remaining, gap) / max(remaining, gap), displays only the top 3 cards, shows pagination dots "1 of 3", and shows a peeking edge of Card 2
```

Scenario 2: Unhappy path
```gherkin
Given all open tasks require "Laptop" and the student selects "Phone Only"
When the Now screen refreshes
Then the deck displays a single calm card reading "Nothing fits this gap right now" with a button to add a quick task and zero red warning badges
```

### US-08: Bedtime protection and recovery-break guardrails (Must-have)

Acceptance criteria:

- [ ] When `bedtime_cutoff - now <= 60` minutes, the engine suppresses all `high` energy `study` cards and places the `Nightly Reset` card at position 1.
- [ ] When logged `continuous_high_focus_mins >= 45`, the engine injects a `10-15m Recovery Break` card at position 1 before offering another `high` energy study block.
- [ ] Guardrail triggers respect mixed-initiative control (`F11`) and never lock the student out of the Backlog screen.
- [ ] (unhappy) When the student manually starts a `high` energy task from the Backlog while a bedtime or recovery guardrail is active, the app allows the override and records an override event in `task_events`.

Scenario 1: Normal case
```gherkin
Given the student's target_bedtime is 23:30 and the current local time is 22:45
When the student opens the Now screen
Then no high-energy study cards appear in the 3-card deck and the Nightly Reset card is placed at Card 1
```

Scenario 2: Unhappy path
```gherkin
Given the student just logged 50 continuous minutes of high-focus study and Card 1 shows "10-15m Recovery Break"
When the student opens Backlog and manually starts a high-focus problem set anyway
Then the Focus Timer starts without blocking the student and logs the manual override in task_events
```

### US-09: Context-aware movement reset cards (Should-have)

Acceptance criteria:

- [ ] When `energy == 'low'` and no `movement` event is logged today, the engine injects an optional `10m Campus Walk` card if `context == 'campus'` and `gap >= 15` minutes, or an optional `35m Home Workout` card if `context == 'home'` and `gap >= 40` minutes.
- [ ] Completing a movement card writes an event with `event_category = 'movement'` and `action = 'completed'` to `task_events`.
- [ ] (unhappy) When the student taps `Not today` on a movement card, movement cards stay hidden for the rest of the calendar day without affecting study or errand cards.

### US-10: Bottom thumb-zone card actions with quick undo (Must-have)

Acceptance criteria:

- [ ] Each Now card places three thumb-zone actions at the bottom: primary `Start`, secondary `Done`, and `Not Now`.
- [ ] Tapping `Not Now` sets `snoozed_until = now + 2 hours`, logs a `snoozed` event in `task_events`, advances to the next card, and shows a 5-second undo snackbar.
- [ ] Tapping `Done` sets `status = 'done'`, records `completed_at`, logs a `completed` event, and shows a 5-second undo snackbar that restores `status = 'open'` if tapped.
- [ ] (unhappy) When the student taps `Not Now` on the last remaining card in the deck, the screen transitions cleanly to the calm empty card with an option to unsnooze items in Backlog.

Scenario 1: Normal case
```gherkin
Given Card 1 on the Now screen is "Lab 3 pre-read" and Card 2 is "Buy index cards"
When the student taps "Not Now" on Card 1
Then "Lab 3 pre-read" gets snoozed_until set to 2 hours ahead, "Buy index cards" becomes Card 1, and an "Undo" snackbar appears for 5 seconds
```

Scenario 2: Unhappy path
```gherkin
Given only 1 card remains on the Now screen
When the student taps "Not Now" and lets the 5-second undo window expire
Then the Now screen displays a calm empty state with a link to view snoozed tasks in Backlog
```

### US-11: Distraction-free Focus Timer with partial progress (Must-have)

Acceptance criteria:

- [ ] Starting a card opens a full-screen countdown displaying the task title, `First 2-Minute Action`, and controls for `Pause / Resume`, `Mark Done`, `Log Partial Progress`, and `Snooze 2h`.
- [ ] Elapsed focus duration is derived from a persisted UTC start timestamp (`started_at`) and pause intervals, so timing stays accurate when the app is backgrounded or the screen locks.
- [ ] Logging partial progress subtracts actual elapsed minutes from `remaining_minutes` (floor 0), adds to `actual_minutes`, writes a `partial` event to `task_events`, and passes the completed block to EMA calibration when finished.
- [ ] (unhappy) When the OS terminates the app mid-session, relaunching detects the unfinished start timestamp and prompts "You focused on [Title] for [N]m. Log it?" with `Log` and `Discard` choices.

Scenario 1: Normal case
```gherkin
Given a student starts a 35m focus session on "Physics Problem Set 2" at 14:00 and backgrounds the app for 20 minutes
When they return at 14:20 and tap "Log Partial Progress"
Then remaining_minutes decreases by 20, actual_minutes increases by 20, and a "partial" task_events row is saved with minutes_logged=20
```

Scenario 2: Unhappy path
```gherkin
Given a student started a focus session on "Essay Outline" 23 minutes ago and the OS killed the app process
When the student reopens PulsePlan
Then the app prompts "You focused on Essay Outline for 23m. Log it?" so elapsed focus time is not silently lost
```

### US-12: 1-tap Class Canceled and Moved exceptions (Must-have)

Acceptance criteria:

- [ ] Tapping the current or upcoming class pill opens a bottom sheet with `Class Canceled` and `Moved / Delayed` (`+30m` or `+1h`) actions.
- [ ] Selecting `Class Canceled` writes a `block_exceptions` row for today's date (`action = 'canceled'`), converts that class slot into a free gap, and recomputes the Now screen within 1 second.
- [ ] Selecting `Moved / Delayed` writes `action = 'rescheduled'` with shifted `new_start_time` and `new_end_time` and updates the gap badge immediately.
- [ ] (unhappy) When the student records a second exception for the same `fixed_block_id` and `exception_date`, the app replaces the prior row cleanly under the `(fixed_block_id, exception_date)` uniqueness constraint and shows an undo snackbar.

Scenario 1: Normal case
```gherkin
Given "CS215" is scheduled today from 10:00 to 11:30 and it is 09:50
When the student taps the "CS215" pill and selects "Class Canceled"
Then a canceled row is saved in block_exceptions for today and the Now gap badge expands across 10:00-11:30 within 1 second
```

Scenario 2: Unhappy path
```gherkin
Given the student already marked today's "CS215" as delayed by "+30m"
When they reopen the class pill and select "Class Canceled"
Then the existing block_exceptions row for today's "CS215" is updated in place without a database constraint error and an "Undo" snackbar appears
```

### US-13: Deadline Pushed action on task cards (Should-have)

Acceptance criteria:

- [ ] Any open task card menu has a `Deadline Pushed` action that lets the student pick a new `due_at` date and time.
- [ ] Saving a pushed deadline updates `tasks.due_at`, recalculates triage urgency, and re-runs the 72-hour CSP feasibility check.
- [ ] (unhappy) When the student picks a new deadline earlier than the current date and time, the picker blocks saving and displays "New deadline must be in the future".

### US-14: Backlog and Weekly Schedule vertical list views (Should-have)

Acceptance criteria:

- [ ] The Backlog view uses standard vertical scrolling to display `open`, `snoozed`, and `done` tasks in separate filter tabs, with a 1-tap `Unsnooze` action on snoozed items.
- [ ] The Weekly Schedule view lists active fixed blocks grouped by day of week (`Mon-Sun`) and lets the student add, edit, or deactivate blocks (`US-05`).
- [ ] (unhappy) When a filter tab has zero matching tasks, the view shows a neutral empty message and a `+` capture button without error states.

### US-15: Schedule-aware anchor wake-time advisor and Clock handoff (Must-have)

Acceptance criteria:

- [ ] The wake-time advisor computes tomorrow's recommended wake time inside `[anchor_wake_earliest, anchor_wake_latest]` (accounting for tomorrow's earliest active class and `default_commute_mins`) and displays a card reading "Set your Clock alarm for [HH:MM]".
- [ ] The card includes an optional 1-tap `.ics` wake reminder download and an optional Apple Shortcuts URL helper on iPhone, while stating plainly that PWAs cannot ring audio alarms while the browser is closed.
- [ ] When tomorrow's class schedule changes (`US-12` or `US-05`), the recommended wake time recalculates immediately.
- [ ] (unhappy) When the student has not yet configured sleep anchors or tries to expect a background browser ring, the screen defaults safely to `07:00-07:45` and displays "Use your phone's Clock app for the ring; browser tabs cannot wake a locked phone".

Scenario 1: Normal case
```gherkin
Given the student has wake window 07:00-07:45 and tomorrow's first class is at 09:00 with a 25m commute buffer
When they view the evening wake-time advisor card
Then the card displays "Set your Clock alarm for 07:15" alongside an optional .ics reminder export and states that the phone's Clock app handles the ring
```

Scenario 2: Unhappy path
```gherkin
Given a student opens the wake-time advisor in mobile Safari expecting an in-browser alarm ring
When they check the alarm setup panel
Then the panel states "Use your phone's Clock app for the ring; browser tabs cannot wake a locked phone" and avoids requesting broken background audio hooks
```

### US-16: Early-class wake pull and social-jetlag warning (Should-have)

Acceptance criteria:

- [ ] When tomorrow's earliest active class requires waking before `anchor_wake_earliest` (accounting for `default_commute_mins` plus preparation buffer), the wake-time advisor pulls the recommended time earlier only as needed for that day.
- [ ] When the recommended wake time shifts more than 60 minutes earlier than `anchor_wake_earliest`, the app displays a calm social-jetlag warning suggesting an earlier bedtime tonight.
- [ ] (unhappy) When tomorrow's early class is canceled via `block_exceptions`, the wake-time advisor restores tomorrow's recommended time back into the normal anchor window.

### US-17: Zero-decision Morning Glance on first morning open (Must-have)

Acceptance criteria:

- [ ] Opening PulsePlan for the first time inside the student's morning wake window opens a read-only Morning Glance screen respecting sleep inertia (`F8`).
- [ ] The screen displays only today's first active class with commute buffer (default `25` minutes), the numeric count of today's top priorities (never an expandable task wall), and one button: `I'm ready - Start my day`.
- [ ] Tapping `I'm ready - Start my day` opens the interactive Now screen (`US-06`, `US-07`) and records that Morning Glance was shown today so subsequent opens go straight to Now.
- [ ] (unhappy) When no active fixed classes are scheduled for today, the first-class slot displays "No classes today" instead of a blank or broken time block.

Scenario 1: Normal case
```gherkin
Given today's first active class is "CS201" at 08:30, default_commute_mins is 25, and 3 tasks are due within 48 hours
When the student opens PulsePlan for the first time at 07:20
Then Morning Glance opens showing "First class: CS201 at 08:30 (leave by 08:05)", "3 priorities today", and one CTA "I'm ready - Start my day"
```

Scenario 2: Unhappy path
```gherkin
Given it is Sunday and the student has zero active class blocks scheduled today
When the student opens PulsePlan for the first time in their morning wake window
Then Morning Glance shows "No classes today" alongside the priority count and the "I'm ready - Start my day" CTA
```

### US-18: Silent 72-hour CSP deadline-cliff detector (Must-have)

Acceptance criteria:

- [ ] Layer 3a runs inside a dedicated Web Worker off the UI thread over all open tasks and exam sessions due within 72 hours, using backtracking with Minimum Remaining Values (MRV), forward checking, capacity constraints (reserving a 10m break after 50m of high-focus work), and a max of 2 sessions per `parent_goal_id` per day.
- [ ] When a feasible assignment exists, the CSP banner stays hidden on the Now screen; when infeasible, a single calm banner appears naming the overflow relative to the window (for example, "Next 48h overbooked by about 1.5h. Starting Lab 4 today avoids a Thursday crunch.").
- [ ] Search stops if runtime reaches 30 ms or 10,000 explored nodes (`NFR-03`) and switches to an earliest-deadline-first (EDF) overflow estimate.
- [ ] (unhappy) When a student has 40+ dense tasks due inside 72 hours and hits the 30 ms / 10,000-node budget, the EDF fallback still computes an overflow warning and the browser UI stays responsive with zero frame drops.

Scenario 1: Normal case
```gherkin
Given open tasks due within 48 hours total 6.5 calibrated hours and Layer 1 free gaps total 5.0 hours across the next 48 hours
When the Web Worker CSP checker finishes after a new task is saved
Then one calm banner appears on the Now screen reading "Next 48h overbooked by about 1.5h. Starting [top task] today avoids a crunch."
```

Scenario 2: Unhappy path
```gherkin
Given a stress-test fixture contains 45 tightly constrained tasks due inside 72 hours
When the Web Worker CSP checker runs
Then the solver halts at the 30 ms or 10,000-node budget, falls back to EDF overflow estimation, and never freezes the Now screen
```

### US-19: Per-course EMA duration calibration (Must-have)

Acceptance criteria:

- [ ] When a task tied to a `course_id` completes, the course's `ema_time_multiplier` updates via `multiplier_new = 0.7 * multiplier_old + 0.3 * (actual_minutes / est_minutes)` and clamps the result to `[0.75, 2.0]`.
- [ ] Subsequent triage time-fit scores and card duration badges multiply `remaining_minutes` by the course's calibrated `ema_time_multiplier`.
- [ ] (unhappy) When `est_minutes == 0` or `actual_minutes < 5`, the calibrator skips the EMA update so accidental taps or zero-minute entries never corrupt the course multiplier.

Scenario 1: Normal case
```gherkin
Given course "CS201" has ema_time_multiplier=1.0 and a task with est_minutes=30 finishes with actual_minutes=45
When the task is marked done
Then CS201's ema_time_multiplier updates to 1.15 and new 30m CS201 tasks display a calibrated duration of 35m
```

Scenario 2: Unhappy path
```gherkin
Given course "CS201" has ema_time_multiplier=1.15 and a student marks a 30m task done after only 2 logged minutes
When the completion handler runs
Then the EMA update is skipped and CS201's ema_time_multiplier remains 1.15
```

### US-20: 2-minute Nightly Reset and neutral reflection (Must-have)

Acceptance criteria:

- [ ] Nightly Reset displays today's completed task count and total logged focus minutes, with zero streak counters or red overdue indicators (`NFR-10`).
- [ ] Each unfinished task targeted for today offers 1-tap `Roll +24h` (updates `due_at`/`target_date` and logs `rolled_over`) or `Shrink to 15m` (sets `remaining_minutes = 15`, `is_heavy = 1`, and logs `shrunk`).
- [ ] The screen captures one 1-tap reflection (`on_track`, `underestimated_time`, `low_energy`, or `surprise_workload`) stored as at most one row per `reflection_date` in `nightly_reflections`.
- [ ] (unhappy) When a student skips Nightly Reset completely, the app displays no guilt prompt or broken-streak banner the next morning and leaves unfinished items open silently.

Scenario 1: Normal case
```gherkin
Given the student finished 3 tasks for 95 focus minutes today and left "Write lab report" unfinished
When they open Nightly Reset, tap "Shrink to 15m" on "Write lab report", and select "Underestimated time"
Then "Write lab report" updates to 15m remaining, a "shrunk" task_events row is logged, and nightly_reflections saves one row for today with blocker_reason="underestimated_time"
```

Scenario 2: Unhappy path
```gherkin
Given the student closes the app at 23:00 without opening Nightly Reset
When they open PulsePlan the next morning
Then no missed-reset warning or broken-streak notice is shown and yesterday's unfinished tasks remain open in the pool
```

### US-21: Native Home Screen and Lock Screen widgets (Could-have, deferred to Later)

Acceptance criteria:

- [ ] Deferred to a future paid native store build (requires paid Apple Developer App Group entitlements on iOS or native Android Glance widgets; free Apple IDs strip custom App Groups and PWAs cannot render OS widgets).
- [ ] When implemented, the Home Screen widget shows the current `#1` next move plus `+` Quick Capture and `Class Canceled` shortcuts, while the Lock Screen widget respects privacy masking (`SEC-05`).
- [ ] (unhappy) When the student has zero open tasks or no usable gap, the widget renders a calm status label ("No active block") and keeps the `+` capture shortcut functional.

### US-22: Local `.ics` timetable import (Should-have)

Acceptance criteria:

- [ ] The student can select a local `.ics` file through the browser file input or Capacitor document picker (no remote calendar URL fetching in v1).
- [ ] The parser enforces a maximum file size of 1 MB and at most 500 events, extracts only `VEVENT` summary, start/end time, location, and basic weekly `RRULE` recurrence, strips HTML/markup to prevent XSS, and shows a review list before saving to `fixed_blocks`.
- [ ] (unhappy) When the student selects a file larger than 1 MB, over 500 events, or with malformed `.ics` syntax, the import rejects the file with a plain error message and leaves IndexedDB untouched.

### US-23: On-device timetable photo OCR (Could-have, deferred to Later)

Acceptance criteria:

- [ ] Timetable photo parsing runs exclusively on-device (client-side WASM OCR or native Vision/ML Kit) with zero image upload over the network.
- [ ] After parsing finishes or fails, any temporary image buffer is discarded automatically, and every parsed class row requires student confirmation before saving to `fixed_blocks`.
- [ ] (unhappy) When OCR returns low-confidence or unreadable text, the app notifies the student ("Could not read this timetable"), discards the image buffer, and links to manual weekly entry (`US-05`).

### US-24: Optional app lock (Could-have)

Acceptance criteria:

- [ ] Settings includes an `App Lock` toggle that is OFF by default and protects app opening using a local PIN/passcode, WebAuthn device credential (where supported), or Capacitor biometric prompt inside the personal `.ipa`.
- [ ] Enabling `App Lock` works offline with zero server call and never breaks local backup export once unlocked.
- [ ] (unhappy) When authentication fails or is canceled, the screen stays locked without revealing schedule or task titles and prompts to retry.

### US-25: Beta consent screen and anonymized research export (Must-have)

Acceptance criteria:

- [ ] Beta builds present an explicit consent screen before enabling research logging, detailing what behavioral metrics are exported and stating that participation is optional and withdrawable at any time.
- [ ] Exporting beta data generates a JSON file containing only anonymized IDs, timestamps, energy/context tags, estimated vs. actual minutes, and action types (`started`, `partial`, `completed`, `snoozed`, `rolled_over`, `shrunk`) with all task titles, `first_tiny_step` strings, course names, and free-text notes stripped.
- [ ] Withdrawing consent stops research export packaging immediately without deleting the student's local tasks.
- [ ] (unhappy) When a student declines consent on the beta prompt, they can still use every app feature normally and the research export option remains disabled.

Scenario 1: Normal case
```gherkin
Given a beta student accepted research consent and completed 10 focus sessions
When they tap "Export Anonymized Beta Data"
Then the generated JSON includes session timings and task_events actions and contains zero occurrences of any task title, course name, or First 2-Minute Action string
```

Scenario 2: Unhappy path
```gherkin
Given a beta student opens the consent screen
When they tap "Decline"
Then the app proceeds directly into normal onboarding and disables beta research export
```

### SEC-01: Offline PWA storage persistence and HTTP security headers (Must-have)

Acceptance criteria:

- [ ] The published PWA serves exclusively over HTTPS with strict HTTP security headers (`Content-Security-Policy` blocking inline scripts and enforcing `connect-src 'none'` by default, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, and `Permissions-Policy` disabling unused hardware APIs).
- [ ] On startup after onboarding, the PWA calls `navigator.storage.persist()` where supported and detects non-standalone Safari sessions to guide Home Screen installation (`SEC-06`) so iOS 7-day ITP tab eviction does not wipe IndexedDB.
- [ ] Inside the personal Capacitor `.ipa`, local WebView storage lives inside the app's sandboxed iOS container with zero external remote URL loading.
- [ ] (unhappy) When `navigator.storage.persist()` returns `false` or the user runs inside a regular Safari tab, the app shows a calm, dismissible backup reminder linking to Add-to-Home-Screen steps and `SEC-04` JSON export without blocking usage.

Scenario 1: Normal case
```gherkin
Given the production PWA is deployed over HTTPS with configured response headers
When a student installs the PWA to their iPhone Home Screen and inspects response headers
Then Content-Security-Policy enforces connect-src 'none' (with opt-in error reporting OFF), X-Content-Type-Options is nosniff, and standalone mode bypasses Safari's 7-day tab purge
```

Scenario 2: Unhappy path
```gherkin
Given a student uses PulsePlan inside a regular Safari tab where navigator.storage.persist() returns false
When they finish their first focus block
Then the app displays a calm, dismissible note recommending "Add to Home Screen" or exporting a JSON backup (SEC-04) and continues working normally
```

### SEC-02: Privacy-safe logging and zero-network release verification (Must-have)

Acceptance criteria:

- [ ] Production logging rules strip or omit task titles, `first_tiny_step` text, course names, block titles, and reflection notes across `console` logs and error handlers.
- [ ] No third-party ad networks, behavioral analytics scripts, or remote font/CSS CDNs are bundled in production builds (all fonts and icons are self-hosted).
- [ ] A 10-minute test session inspected in browser DevTools Network tab (and under Service Worker offline mode) records zero outbound HTTP/HTTPS requests after initial static asset load when opt-in error reporting is OFF (`NFR-07`).
- [ ] (unhappy) When an unhandled error occurs during task creation in a production build, the error handler records only error codes and stack frames without logging the user's task title or description.

Scenario 1: Normal case
```gherkin
Given the production PWA is loaded with opt-in error reporting OFF and DevTools Network recording active
When a tester completes onboarding, adds 3 tasks, runs a focus timer, and logs a Nightly Reset over 10 minutes
Then DevTools records zero outbound network requests after the initial static asset load
```

Scenario 2: Unhappy path
```gherkin
Given a simulated IndexedDB write error fires while saving a task titled "Therapy intake form"
When the error logger writes diagnostics
Then the captured log entry contains the Dexie error name and zero occurrences of "Therapy intake form"
```

### SEC-03: Two-step Erase All Data control (Must-have)

Acceptance criteria:

- [ ] Settings includes an `Erase All Data` action requiring a two-step confirmation dialog using neutral data-safety wording (for example, "This deletes all local tasks, schedules, and settings from this browser or device and cannot be undone").
- [ ] Confirming deletion deletes the Dexie/IndexedDB database, clears `localStorage` and `sessionStorage`, purges Service Worker caches, and reloads cleanly into onboarding (`US-01`).
- [ ] (unhappy) When the student cancels on either confirmation step, zero records, schedules, or cached assets are deleted.

Scenario 1: Normal case
```gherkin
Given a student has 12 tasks, 5 fixed blocks, and 4 nightly reflections stored in IndexedDB
When they tap "Erase All Data" and complete both confirmation prompts
Then IndexedDB, localStorage, and Service Worker data caches are cleared and onboarding opens cleanly
```

Scenario 2: Unhappy path
```gherkin
Given a student opens "Erase All Data" and taps "Continue" on step 1
When they tap "Cancel" on the final confirmation prompt
Then all tasks, fixed blocks, reflections, and settings remain intact
```

### SEC-04: Local JSON data export and backup restore (Must-have)

Acceptance criteria:

- [ ] Settings has an `Export Backup (JSON)` control that serializes `user_settings`, `courses`, `fixed_blocks`, `block_exceptions`, `goals`, `tasks`, `triage_sessions`, `task_events`, and `nightly_reflections` into a schema-versioned JSON file downloaded via browser save, Web Share API, or Capacitor Share sheet.
- [ ] Settings has a `Restore Backup (JSON)` control that validates schema version and table types, previews record counts, and restores all 9 Dexie stores inside a single atomic transaction so students can recover immediately if Safari clears storage.
- [ ] Restoring a backup strips unexpected fields and rejects files over 5 MB before writing to IndexedDB.
- [ ] (unhappy) When a student selects a corrupted, mismatched-schema, or oversized JSON file during restore, the app blocks import with a plain error message and leaves existing IndexedDB records untouched.

Scenario 1: Normal case
```gherkin
Given a student has 8 open tasks and 4 fixed blocks in IndexedDB
When they export a JSON backup, erase local storage, and run "Restore Backup (JSON)" with the exported file
Then all 8 tasks and 4 fixed blocks are restored atomically and appear on the Now screen
```

Scenario 2: Unhappy path
```gherkin
Given a student already has 5 active tasks stored in PulsePlan
When they select a malformed JSON file in "Restore Backup (JSON)"
Then the import fails with "Invalid backup file; no data was changed" and all 5 existing tasks remain intact
```

### SEC-05: Classroom privacy mode (Must-have)

Acceptance criteria:

- [ ] `Classroom Privacy Mode` defaults to ON for browser tab titles (`PulsePlan` only, never showing the active task title in `<title>`) and any optional local notification text (`Next: study block (35m)` or `Next: errand (15m)`).
- [ ] The Now and Backlog headers include a 1-tap `Hide titles` eye toggle that masks sensitive task and errand titles on screen in crowded classrooms or libraries while keeping duration, energy, and Start/Done controls usable.
- [ ] Students can reveal titles with one tap or turn off masked notifications in Settings.
- [ ] (unhappy) When a student creates an errand titled "Pick up prescription" with Classroom Privacy Mode ON and enables `Hide titles`, zero characters of "Pick up prescription" appear in the browser tab title, visible card header, or optional notification preview.

Scenario 1: Normal case
```gherkin
Given Classroom Privacy Mode is at its default ON setting and the student starts a 35m focus session on "CS201 Exam Prep"
When the student inspects the browser tab title and optional session notification
Then the tab reads "PulsePlan" and the notification reads "Study block (35m)" without exposing "CS201 Exam Prep"
```

Scenario 2: Unhappy path
```gherkin
Given a student creates an errand titled "Pick up prescription" and taps the "Hide titles" toggle in a lecture hall
When the Now card renders
Then the card displays "Errand (15m)" and hides "Pick up prescription" until toggled back
```

### SEC-06: Just-in-time browser permissions and non-nagging install guide (Must-have)

Acceptance criteria:

- [ ] The PWA never triggers browser notification, camera, or install prompts during initial landing or onboarding (`US-01`, `US-02`).
- [ ] The `Add to Home Screen` guide (tailored for iOS Safari Share sheet vs. Android Chrome install prompt) appears only after the student finishes onboarding or their first focus block, and remembers dismissal.
- [ ] Any optional permission request appears only when the student taps the feature that needs it, preceded by a plain rationale screen, and declining leaves all core triage, capture, focus, and Nightly Reset features fully usable.
- [ ] (unhappy) When a student dismisses the Home Screen guide or denies browser notifications, the app never repeats modal popups and keeps a quiet link inside Settings instead.

Scenario 1: Normal case
```gherkin
Given a student visits the PulsePlan PWA URL for the first time and completes Steps 1 and 2 of onboarding
When they land on the Now screen
Then zero browser permission dialogs or blocking install modals have appeared
```

Scenario 2: Unhappy path
```gherkin
Given a student dismisses the "Add to Home Screen" banner after their first focus block
When they reload PulsePlan on later sessions
Then the install banner stays hidden and installation instructions remain available in Settings
```

### SEC-07: Hosted privacy policy and in-app RA 10173 notice (Must-have)

Acceptance criteria:

- [ ] A plain-language privacy policy is hosted at `/privacy` inside the published PWA and linked from Settings and the footer.
- [ ] Both `/privacy` and the in-app notice explain zero-backend browser-local storage, Safari 7-day tab eviction vs. Home Screen persistence, RA 10173 user rights (JSON export/restore in `SEC-04` and full erase in `SEC-03`), and optional anonymized beta consent (`US-25`).
- [ ] Every disclosure matches verified runtime behavior (`SEC-02`, `NFR-07`).
- [ ] (unhappy) When a pre-release audit detects an added script, external font URL, or telemetry endpoint not declared in `/privacy`, deployment is blocked until the asset is self-hosted/removed or the notice is updated.

Scenario 1: Normal case
```gherkin
Given the Release 3 PWA candidate is ready for public static hosting
When the developer audits /privacy and Settings privacy copy against DevTools network logs (SEC-02)
Then all claims match the verified zero-network offline behavior and link cleanly inside the app
```

Scenario 2: Unhappy path
```gherkin
Given a pre-release build check finds an undocumented external CDN script or font request
When the release checklist is evaluated
Then public deployment is blocked until the external request is removed and re-verified
```

### SEC-08: PWA release hardening, OWASP ASVS L1 audit, and `.ipa` CI hygiene (Must-have)

Acceptance criteria:

- [ ] Applicable OWASP ASVS L1 controls for a static client-side PWA (strict `Content-Security-Policy` headers, zero `dangerouslySetInnerHTML` or unsafe HTML sinks, sanitized `.ics` parsing, self-hosted fonts/assets, and HTTPS) are checked off in a release audit log.
- [ ] Automated `npm audit` reports zero unresolved high or critical issues, production Vite bundles strip source maps and dev tools, and security headers are verified against the live staging URL.
- [ ] The GitHub Actions unsigned `.ipa` workflow (`EN-04`) builds with `CODE_SIGNING_ALLOWED=NO` and stores zero Apple IDs, certificates, or provisioning secrets in the repository.
- [ ] (unhappy) When CI detects a committed secret, a high/critical CVE, or an unsafe HTML injection pattern, the workflow fails and blocks merging or deployment.

Scenario 1: Normal case
```gherkin
Given the Release 3 PWA candidate and Capacitor unsigned .ipa workflow pass CI
When the developer runs the OWASP ASVS L1 checklist, header check, and npm audit
Then zero high/critical CVEs exist, HTTP security headers pass on staging, zero external font/tracker requests fire, and zero Apple credentials exist in Git
```

Scenario 2: Unhappy path
```gherkin
Given a pull request introduces an npm package with a critical CVE or commits an Apple signing certificate into the repository
When CI security checks run
Then the pipeline fails immediately and blocks merge and deployment
```

### EN-01: Vite + React + TypeScript + PWA scaffold and stack ADR-001 (Must-have)

Acceptance criteria:

- [ ] The Vite + React + strict TypeScript (`strict: true`) + `vite-plugin-pwa` project scaffolds cleanly on Linux with Vitest configured for pure TypeScript engine unit tests, runs locally via `npm run dev`, and builds an offline-installable PWA production bundle (`npm run build`).
- [ ] Architecture Decision Record `ADR-001` records the chosen stack (Vite + React + TS + Dexie.js PWA for $0 public publishing across iPhone, Android, and laptops + Capacitor unsigned `.ipa` via GitHub Actions `macos-latest` for personal iPhone sideloading) plus why native-only SwiftUI (requires macOS), Flutter (no $0 Linux-to-iPhone loop), and paid Expo/EAS ($99/year Apple Developer gate + iPhone-only beta + WASM `COOP`/`COEP` headers on web) were not chosen for v1.
- [ ] (unhappy) When `npm run build` fails to generate a valid Web App Manifest and offline Service Worker precache, `EN-01` blocks downstream R1 stories until fixed.

Scenario 1: Normal case
```gherkin
Given the solo developer initializes the Vite + React + TypeScript PWA workspace on Linux
When they run Vitest unit tests, run npm run build, and open the built PWA on their iPhone over LAN
Then the smoke test passes on Linux, the Service Worker precaches static assets for offline launch, and ADR-001 is committed
```

Scenario 2: Unhappy path
```gherkin
Given a Vite PWA plugin misconfiguration omits the manifest or fails Service Worker registration
When the production build verification runs
Then EN-01 stays incomplete until manifest and offline precache validation pass
```

### EN-02: Solo GitHub repo setup, CI pipeline, and scanning (Must-have)

Acceptance criteria:

- [ ] The GitHub repository protects `main` via a branch ruleset requiring pull requests and green CI checks, restricts merges to Squash and Merge with automatic branch deletion, defines labels and 3 Milestones (`R1`, `R2`, `R3`), and includes `.github/PULL_REQUEST_TEMPLATE.md`.
- [ ] GitHub Actions CI runs `ESLint`, `tsc --noEmit`, Vitest unit tests, `npm audit`, secret scanning, and `npm run build` (PWA production build check) on every pull request.
- [ ] (unhappy) When a pull request fails lint, typecheck, unit tests, PWA build, or secret scanning, GitHub blocks merging into `main` until fixed.

Scenario 1: Normal case
```gherkin
Given the solo developer opens a feature-branch pull request against main with clean code and passing tests
When CI finishes running lint, tsc, Vitest, npm audit, secret scan, and build-pwa
Then all required status checks turn green and the self-reviewed PR can Squash-merge into main
```

Scenario 2: Unhappy path
```gherkin
Given the developer pushes a commit containing a hardcoded token string or a failing Vitest test
When CI runs on the pull request
Then the secret scan or test job fails and the main branch ruleset blocks merging
```

### EN-03: Offline IndexedDB (Dexie) 9-table schema, migrations, UTC storage, and 72h block expander (Must-have)

Acceptance criteria:

- [ ] All 9 tables and 4 compound indexes from blueprint Section 6 (`user_settings`, `courses`, `fixed_blocks`, `block_exceptions`, `goals`, `tasks`, `triage_sessions`, `task_events`, `nightly_reflections`) are defined in Dexie.js with TypeScript interfaces and referential integrity helpers.
- [ ] All persisted timestamps use UTC ISO-8601 strings and convert to device local time on display, with Vitest coverage across DST transitions (`NFR-05`); gap finder inputs standardize on epoch minutes/UTC timestamps so datetimes and minute integers are never mixed.
- [ ] A deterministic expander converts weekly `fixed_blocks` plus `block_exceptions` into dated local-day intervals across the rolling 72-hour window for Layers 1 and 3a.
- [ ] (unhappy) When a Dexie schema upgrade throws an error mid-migration, the app preserves the pre-upgrade data snapshot and presents a JSON export recovery download (`NFR-08`).

Scenario 1: Normal case
```gherkin
Given a fresh Dexie IndexedDB database initializes with schema v1 and contains a Monday 10:00-11:30 class block
When the 72h expander runs on Sunday at 18:00 local time
Then it emits a dated UTC interval for Monday 10:00-11:30 and merges overlapping blocks cleanly for Layer 1 and Layer 3a
```

Scenario 2: Unhappy path
```gherkin
Given a simulated Dexie v1-to-v2 upgrade throws an exception midway through execution
When the app launches with existing v1 data
Then the prior data remains intact with zero silent wipe and the app presents a JSON recovery export button
```

### EN-04: Capacitor iOS wrapper and GitHub Actions unsigned `.ipa` build (Must-have)

Acceptance criteria:

- [ ] Capacitor (`@capacitor/core`, `@capacitor/ios`) wraps the built Vite PWA (`dist/`) into an `ios/` Xcode project without breaking standard web PWA builds.
- [ ] A GitHub Actions workflow on `macos-latest` runs `npx cap sync ios`, compiles an archive with `CODE_SIGNING_ALLOWED=NO CODE_SIGNING_ROOT="" CODE_SIGNING_REQUIRED=NO`, packages `Payload/App.app` into `PulsePlan-unsigned.ipa`, and uploads it as a downloadable workflow artifact ($0 cost, zero Apple credentials in Git).
- [ ] The resulting `PulsePlan-unsigned.ipa` sideloads cleanly onto `sire`'s physical iPhone via SideStore, AltStore, or Sideloadly and passes offline triage, focus timer, and backup export checks.
- [ ] (unhappy) When a Capacitor plugin or Xcode version mismatch breaks the `macos-latest` archive step, the workflow fails cleanly with build logs without affecting public PWA deployments.

Scenario 1: Normal case
```gherkin
Given the Vite PWA builds cleanly and the Capacitor ios project is synced
When the developer triggers the GitHub Actions Build Unsigned IPA workflow on macos-latest
Then the workflow produces PulsePlan-unsigned.ipa with zero committed signing secrets and the file installs and runs offline on sire's iPhone via sideloading
```

Scenario 2: Unhappy path
```gherkin
Given an incompatible native Capacitor plugin breaks xcodebuild archive on macos-latest
When the unsigned .ipa workflow runs
Then the .ipa job fails with clear Xcode error logs while the public web PWA build and deployment stay green and unaffected
```

### EN-05: Lightweight STRIDE threat model and PWA/Capacitor data inventory (Must-have)

Acceptance criteria:

- [ ] A written STRIDE-lite threat model covers IndexedDB/Safari storage eviction, DOM-XSS and `.ics` untrusted input parsing, HTTP `Content-Security-Policy` headers, third-party CDN/font leakage, Capacitor WebView boundaries, and future cloud sync boundaries.
- [ ] A data inventory maps every column in the 9 blueprint tables to its sensitivity level, local retention rule, and RA 10173 basis.
- [ ] (unhappy) When a new feature introduces a field, external script, or file parser missing from the threat model, self-review PR checks flag it and require updating the threat model before merge.

Scenario 1: Normal case
```gherkin
Given the solo developer completes the R1 security review
When the threat model and data inventory are committed to the repo
Then every IndexedDB store, untrusted input parser, HTTP header, and Capacitor surface has a mapped threat and mitigation linked to SEC-01 through SEC-08
```

Scenario 2: Unhappy path
```gherkin
Given a later PR proposes adding an external font URL or new file parser not covered in EN-05
When the self-review PR checklist runs
Then merge is held until the threat model and data inventory are updated or the external call is removed
```

### EN-06: Student discovery interviews (3-5 participants, Android and iPhone) (Must-have)

Acceptance criteria:

- [ ] The solo developer conducts 3-5 structured interviews with college students across at least two degree programs (covering both Android and iPhone users) on task avoidance, gap usage, Clock-app wake handoffs (`A3`), offline PWA acceptance (`A4`), and classroom privacy.
- [ ] Interview notes are anonymized with participant codes (`I1` through `I5`), mapped into Section 1 and Section 2 of this backlog, and used to run the first stakeholder walk-through in Section 11.
- [ ] (unhappy) When interviews show that a majority of students reject a core assumption (such as single-device offline PWA or Clock-app handoff), the developer logs the finding in Section 11 and revises R2 scope before building affected stories.

Scenario 1: Normal case
```gherkin
Given 3-5 college students across Android and iPhone complete structured interviews using the discussion guide
When findings are synthesized and coded as I1-I5 with no personal identifiers
Then Sections 1, 2, and 11 are updated with validated evidence and assumption checks
```

Scenario 2: Unhappy path
```gherkin
Given 4 of 5 interviewed students report they will not use a single-device planner without sync
When interview synthesis finishes
Then assumption A4 is marked invalidated in the backlog and R2/R3 scope is re-evaluated
```

### EN-07: Opt-in error reporting with PII scrubbing (Should-have)

Acceptance criteria:

- [ ] Error reporting is OFF by default (keeping HTTP `Content-Security-Policy` at `connect-src 'none'`) and activates only if a beta tester explicitly opts in inside Settings (`SEC-02`).
- [ ] Outbound error payloads pass through a client-side scrubber that removes task titles, course names, block titles, URLs with user params, and free-text reflections before transmission.
- [ ] (unhappy) When a test error is triggered with a task title in memory, inspecting the scrubbed payload confirms zero user-entered strings appear in breadcrumbs or stack metadata.

### EN-08: Web and mobile PWA accessibility pass (Should-have)

Acceptance criteria:

- [ ] Every core screen (Onboarding, Now, Focus Timer, Quick Capture, Nightly Reset, Backlog, Settings) scales cleanly up to 200% browser zoom / OS text size without clipping primary buttons (`NFR-09`).
- [ ] All interactive controls meet minimum touch targets (`>= 44px`), maintain WCAG AA color contrast, support full keyboard navigation on laptops, and carry semantic ARIA labels for VoiceOver and TalkBack.
- [ ] (unhappy) When an automated axe/Lighthouse check or screen-reader sweep finds an unlabeled button, focus trap, or clipped CTA at 200% zoom, the defect is fixed before the R3 beta launch.

## 5. Quality requirements and constraints (EARS)

| ID | Requirement | EARS pattern | Type | Source | Number agreed with |
|---|---|---|---|---|---|
| NFR-01 | When the student opens the Now screen or changes energy or context, the system shall render updated triage cards within 200 ms at p95 on mobile Safari (iPhone) and mid-range mobile Chrome (Android). | Event-driven | Quality | F2, F4, F13 | Solo developer (pending student validation) |
| NFR-02 | The system shall execute Layer 1 gap finding, Layer 2 triage scoring, Layer 3a CSP feasibility checks, and Layer 3b EMA calibration fully client-side via IndexedDB (Dexie) and a Service Worker with zero backend API. | Ubiquitous | Quality | F13 | Solo developer (pending student validation) |
| NFR-03 | When the Layer 3a CSP backtracking search in the Web Worker exceeds 30 ms of execution time or 10,000 explored nodes, the system shall terminate search and return an earliest-deadline-first (EDF) overflow estimate. | Event-driven | Quality | B1, F6 | Solo developer (pending student validation) |
| NFR-04 | While Classroom Privacy Mode (`SEC-05`) is enabled, the system shall display zero user-entered task, course, or errand titles in browser tabs, masked card views, or optional local notifications. | State-driven | Quality | F21 | Solo developer (pending student validation) |
| NFR-05 | The system shall store all timestamps in UTC ISO-8601 format and convert them to the device's local time zone on display, with automated test coverage across DST transitions. | Ubiquitous | Constraint | B1, F13 | Solo developer (pending student validation) |
| NFR-06 | While the device is in airplane mode after initial load, the installed PWA shall boot to the Now screen and persist IndexedDB reads and writes with zero failed asset loads in 100% of offline launch tests. | State-driven | Quality | F12, F13, P3 | Solo developer (pending student validation) |
| NFR-07 | While opt-in error reporting is disabled, production builds shall make zero outbound network requests after initial static asset caching (enforced by `Content-Security-Policy: connect-src 'none'`). | State-driven | Constraint | F13, F20, F24 | Solo developer (pending student validation) |
| NFR-08 | If a local Dexie/IndexedDB schema migration fails during startup, the system shall preserve the pre-upgrade data snapshot and present a JSON export recovery download. | Unwanted behavior | Quality | F13, F20, F24 | Solo developer (pending student validation) |
| NFR-09 | The system shall support browser zoom and OS text scaling up to 200% without clipping primary actions, maintain minimum touch targets of 44px, and support keyboard and screen-reader navigation. | Ubiquitous | Quality | F11, F23 | Solo developer (pending student validation) |
| NFR-10 | The system shall contain zero red overdue states, streak counters, or loss-framed task messages across all task, reminder, and Nightly Reset copy. | Ubiquitous | Constraint | F1, F18 | Solo developer (pending student validation) |
| NFR-11 | When the student launches the installed PWA from a cold start, the system shall display the Now screen within 2.0 seconds on mobile Safari and mid-range Android Chrome. | Event-driven | Quality | F2, F13 | Solo developer (pending student validation) |

## 6. Use case

### Use-case diagram

The diagram below defines the system boundary for the PulsePlan offline-first PWA (and personal sideloaded Capacitor `.ipa`), mapping the student and the browser Service Worker / IndexedDB runtime to the primary flows.

```mermaid
flowchart LR
    Student["Student"]
    SW["Browser Service Worker and IndexedDB storage"]

    subgraph PulsePlan["PulsePlan offline PWA and personal Capacitor .ipa"]
        UC1(["Check in energy and context"])
        UC2(["View up to 3 Now cards"])
        UC3(["Start focus timer"])
        UC4(["Log done or partial progress"])
        UC5(["Report class canceled or moved"])
        UC6(["Check wake-time advisor and Morning Glance"])
        UC7(["Complete 2-minute Nightly Reset"])
    end

    Student --> UC1
    Student --> UC2
    Student --> UC3
    Student --> UC4
    Student --> UC5
    Student --> UC6
    Student --> UC7
    SW --> UC2
    SW --> UC4
    SW --> UC7
```

### UC-01: Run one triage-to-focus cycle between classes

| Field | Description |
|---|---|
| Primary actor | College student |
| Supporting actor | Browser Service Worker and IndexedDB (Dexie) local storage |
| Precondition | 1. The student has completed progressive onboarding (`onboarding_completed = 1`) with sleep anchors saved.<br>2. At least one open task exists in local IndexedDB (`status = 'open'`).<br>3. The student is between scheduled fixed blocks or before `target_bedtime`. |
| Main success scenario | 1. Student opens the installed PulsePlan PWA (or personal sideloaded `.ipa`) between classes.<br>2. Layer 1 expands today's `fixed_blocks` with `block_exceptions` and computes the active free gap (for example, `45m free until CS215`).<br>3. Student taps current energy (`Medium`) and context (`Campus` or `Laptop`); the app logs a `triage_sessions` row.<br>4. Layer 2 evaluates JITAI guardrails, filters incompatible or snoozed tasks, scores remaining candidates using `T = min(remaining, gap) / max(remaining, gap)`, and renders up to 3 swipeable cards within 200 ms.<br>5. Student reviews Card 1, reads its `First 2-Minute Action`, and taps `Start`.<br>6. The Focus Timer persists a UTC start timestamp in IndexedDB and runs a distraction-free countdown.<br>7. When the student finishes or stops early, they tap `Mark Done` or `Log Partial Progress`; the app subtracts logged minutes, writes a `task_events` row, and updates the course's `ema_time_multiplier` when completed.<br>8. If cumulative `continuous_high_focus_mins >= 45`, Layer 2 injects a `10-15m Recovery Break` as Card 1 on return to the Now screen. |
| Extensions | **1a. Current time is within 60 minutes of `target_bedtime`:**<br>1. Layer 2 suppresses all `high` energy study cards.<br>2. The Now screen displays the `Nightly Reset` card at position 1 so the student can close the day without late-night cramming.<br>**2a. Professor cancels or delays the next class:**<br>1. Student taps the class pill on the Now screen and selects `Class Canceled` or `Moved / Delayed`.<br>2. The app writes a `block_exceptions` row for today and recomputes the free gap and 3-card deck within 1 second.<br>**3a. Zero tasks match the selected energy, context, or gap:**<br>1. The Now screen renders one calm empty card ("Nothing fits this gap right now") with a `+` Quick Capture button and zero red warnings.<br>**5a. Browser tab or OS terminates the app mid-session while backgrounded:**<br>1. On relaunch, the Focus Timer reads the persisted UTC start timestamp from IndexedDB.<br>2. The app prompts "You focused on [Title] for [N]m. Log it?" so partial progress and EMA calibration stay intact. |
| Postcondition | Logged focus minutes are saved in `tasks` and `task_events`, the course EMA multiplier reflects real work time (when eligible), and the Now screen updates to either a recovery break or the next best move. |
| Stories covered | `US-06` (check-in and gap badge), `US-07` (3-card Now deck), `US-08` (bedtime and recovery guardrails), `US-10` (Start/Done/Not Now actions), `US-11` (Focus Timer and partial progress), `US-12` (class canceled/moved), `US-19` (EMA calibration). |

## 7. Story map

|  | 1. Set up | 2. Capture | 3. Decide now | 4. Do & recover | 5. Handle changes | 6. Wake & reflect | 7. Trust & privacy |
|---|---|---|---|---|---|---|---|
| **Milestone 1: R1 - Core Offline PWA MVP ($0)** | **EN-01..EN-03, EN-05, EN-06:** Vite/React/TS PWA scaffold + ADR-001, CI, Dexie 9-table schema + 72h expander, threat model, interviews <br><br> **US-01:** Sleep anchor defaults <br><br> **US-02:** Onboarding first context -> Now | **US-03:** Quick Capture (`+`) <br><br> **US-04:** Spaced exam/project auto-chunking <br><br> **US-05:** Weekly fixed blocks <br><br> **US-14:** Backlog & weekly schedule *(Should)* | **US-06:** Check-in bar + auto gap badge <br><br> **US-07:** 3-card ranked Now deck <br><br> **US-10:** Start / Done / Not Now + undo <br><br> **US-09:** Movement reset cards *(Should)* | **US-11:** Focus Timer + partial progress <br><br> **US-08:** Recovery-break injection after 45m high focus | **US-12:** 1-tap Class Canceled / Moved <br><br> **US-13:** Deadline Pushed *(Should)* | **US-08:** Bedtime cutoff triggering Nightly Reset card | **SEC-01:** PWA persistence & HTTP CSP headers <br><br> **SEC-02:** Privacy-safe logs & zero network <br><br> **SEC-03:** Two-step Erase All Data <br><br> **SEC-04:** JSON export & backup restore |
| **Milestone 2: R2 - Sleep Advisor, 72h CSP, Nightly Reset & Personal `.ipa` ($0)** | **EN-04:** Capacitor iOS wrapper + GitHub Actions unsigned `.ipa` for personal sideloading | **US-22:** Local `.ics` timetable import *(Should)* | **US-18:** 72h Web Worker CSP deadline-cliff banner | **US-19:** Per-course EMA duration calibration | *CSP re-runs on deadline/class changes* | **US-15:** Anchor wake-time advisor & Clock handoff <br><br> **US-17:** Morning Glance on first morning open <br><br> **US-20:** 2-minute Nightly Reset <br><br> **US-16:** Early-class pull & jetlag warning *(Should)* | **SEC-05:** Classroom privacy mode (default ON) <br><br> **SEC-06:** Just-in-time permissions & Home Screen guide |
| **Milestone 3: R3 - Public PWA Launch & Campus Beta ($0)** | **EN-08:** Web & mobile PWA accessibility pass *(Should)* | *Beta usability tuning across iPhone, Android, laptop* | *Beta acceptance-rate checks (A2)* | *Beta calibration checks* | *Bug fixes from 2-week campus PWA beta* | *Clock handoff & Morning Glance QA* | **SEC-07:** Hosted `/privacy` policy & RA 10173 notice <br><br> **US-25:** Beta consent & anonymized export <br><br> **SEC-08:** OWASP ASVS L1 hardening & `.ipa` CI hygiene <br><br> **EN-07:** Opt-in error telemetry *(Should)* <br><br> **US-24:** Optional app lock *(Could)* |
| **Later** <br> *(Post-v1 / Paid Native Store Build)* | Paid App Store / Google Play release with native `AlarmKit` & `AlarmManager` | **US-23:** On-device timetable photo OCR *(split first)* | **US-21:** Native Home/Lock Screen widgets *(paid App Groups)* <br><br> Contextual bandit tuning | Adaptive break lengths | Cross-device conflict handling | Sleep-history summary | Cloud sync + account + in-app account deletion + encrypted sync |

## 8. The ordered backlog

Every story and deferred item appears in one strict priority order with no ties. Following `WORKING_AGREEMENT.md`, solo execution uses **Continuous Kanban** grouped into three **$0 GitHub Milestones** (`R1`, `R2`, `R3`) with no formal Scrum sprints. The reference horizon is 33 weeks (132 solo dev-days at ~4 focused dev-days/week).

| Rank | Story | MoSCoW | Size (S/M/L) | Value / effort quadrant | Milestone |
|---|---|---|---|---|---|
| 1 | EN-01: Vite + React + TypeScript + PWA scaffold and stack ADR-001 | Must | S | Quick win | R1 |
| 2 | EN-05: Lightweight STRIDE threat model and PWA/Capacitor data inventory | Must | S | Quick win | R1 |
| 3 | EN-02: Solo GitHub repo setup, CI pipeline, and scanning | Must | S | Quick win | R1 |
| 4 | EN-03: Offline IndexedDB (Dexie) 9-table schema, migrations, UTC storage, and 72h block expander | Must | M | Big bet | R1 |
| 5 | EN-06: Student discovery interviews (3-5 participants, Android and iPhone) | Must | S | Quick win | R1 |
| 6 | US-05: Weekly fixed blocks entry | Must | S | Quick win | R1 |
| 7 | SEC-02: Privacy-safe logging and zero-network release verification | Must | S | Quick win | R1 |
| 8 | US-03: Unified Quick Capture for study tasks and errands | Must | M | Big bet | R1 |
| 9 | US-06: Energy and context check-in bar with auto gap badge | Must | S | Quick win | R1 |
| 10 | US-07: Anti-dashboard Now screen with up to 3 ranked cards | Must | M | Big bet | R1 |
| 11 | US-10: Bottom thumb-zone card actions with quick undo | Must | S | Quick win | R1 |
| 12 | US-11: Distraction-free Focus Timer with partial progress | Must | M | Big bet | R1 |
| 13 | US-01: Sleep anchor setup with prefilled defaults | Must | S | Quick win | R1 |
| 14 | US-02: Onboarding first context and immediate Now screen | Must | S | Quick win | R1 |
| 15 | US-04: Spaced exam and project auto-chunking | Must | M | Big bet | R1 |
| 16 | US-08: Bedtime protection and recovery-break guardrails | Must | S | Quick win | R1 |
| 17 | US-12: 1-tap Class Canceled and Moved exceptions | Must | S | Quick win | R1 |
| 18 | SEC-03: Two-step Erase All Data control | Must | S | Quick win | R1 |
| 19 | SEC-04: Local JSON data export and backup restore | Must | S | Quick win | R1 |
| 20 | SEC-01: Offline PWA storage persistence and HTTP security headers | Must | S | Quick win | R1 |
| 21 | US-14: Backlog and Weekly Schedule vertical list views | Should | M | Big bet | R1 |
| 22 | US-13: Deadline Pushed action on task cards | Should | S | Quick win | R1 |
| 23 | US-09: Context-aware movement reset cards | Should | S | Quick win | R1 |
| 24 | US-15: Schedule-aware anchor wake-time advisor and Clock handoff | Must | S | Quick win | R2 |
| 25 | US-17: Zero-decision Morning Glance on first morning open | Must | S | Quick win | R2 |
| 26 | US-19: Per-course EMA duration calibration | Must | S | Quick win | R2 |
| 27 | US-18: Silent 72-hour CSP deadline-cliff detector | Must | M | Big bet | R2 |
| 28 | US-16: Early-class wake pull and social-jetlag warning | Should | S | Quick win | R2 |
| 29 | US-20: 2-minute Nightly Reset and neutral reflection | Must | M | Big bet | R2 |
| 30 | SEC-05: Classroom privacy mode | Must | S | Quick win | R2 |
| 31 | SEC-06: Just-in-time browser permissions and non-nagging install guide | Must | S | Quick win | R2 |
| 32 | EN-04: Capacitor iOS wrapper and GitHub Actions unsigned `.ipa` build | Must | S | Quick win | R2 |
| 33 | US-22: Local `.ics` timetable import | Should | M | Big bet | R2 |
| 34 | SEC-07: Hosted privacy policy and in-app RA 10173 notice | Must | S | Quick win | R3 |
| 35 | US-25: Beta consent screen and anonymized research export | Must | S | Quick win | R3 |
| 36 | SEC-08: PWA release hardening, OWASP ASVS L1 audit, and `.ipa` CI hygiene | Must | S | Quick win | R3 |
| 37 | EN-08: Web and mobile PWA accessibility pass | Should | S | Quick win | R3 |
| 38 | EN-07: Opt-in error reporting with PII scrubbing | Should | S | Quick win | R3 |
| 39 | US-24: Optional app lock | Could | S | Fill-in | R3 |
| 40 | US-21: Native Home Screen and Lock Screen widgets (WidgetKit / Android Glance - requires paid Apple Developer App Groups) | Could | L | Big bet | Later (split first) |
| 41 | US-23: On-device timetable photo OCR | Could | L | Big bet | Later (split first) |
| 42 | *Deferred:* Paid App Store and Google Play native release with OS wake alarms (`AlarmKit` iOS 26+ / `AlarmManager` Android; Apple Inc., 2026; Android Developers, 2026) | Could | L | Big bet | Later |
| 43 | *Deferred:* Cloud sync, user accounts, and in-app account deletion (TLS, row-level security, encrypted local backup) | Could | L | Big bet | Later |
| 44 | *Out-of-scope:* Contextual multi-armed bandit personalization (Tewari & Murphy, 2017) | Won't | L | Time sink | Not this time |
| 45 | *Out-of-scope:* Streaks, leaderboards, and social comparison feeds (conflicts with F1) | Won't | M | Time sink | Not this time |
| 46 | *Out-of-scope:* Loss-framed or guilt-inducing overdue notifications (conflicts with F1, F18) | Won't | S | Time sink | Never |
| 47 | *Out-of-scope:* University LMS (Canvas / Moodle) API integration | Won't | L | Time sink | Not this time |
| 48 | *Out-of-scope:* In-app monetization, paywalls, and premium subscription tiers | Won't | M | Time sink | Not this time |

### How we ordered it

The ordering keeps the entire project at $0 while delivering a working offline PWA early and adding the personal sideloaded `.ipa` once the core loop is stable. Milestone 1 (`R1`) starts with the Vite + React + TypeScript PWA scaffold (`EN-01`), STRIDE threat model (`EN-05`), GitHub CI (`EN-02`), and Dexie 9-table schema plus 72-hour expander (`EN-03`), then builds the walking skeleton (fixed blocks, Quick Capture, check-in bar, 3-card Now deck, actions, and Focus Timer) by Rank 12 paired with zero-network logging (`SEC-02`) and cross-platform classmate interviews (`EN-06`). Ranks 13-20 finish onboarding, spaced chunking, bedtime/recovery guardrails, class exceptions, data erasure, mandatory JSON export/restore (`SEC-04`), and PWA storage persistence plus HTTP CSP headers (`SEC-01`). Milestone 2 (`R2`) adds the wake-time advisor (`US-15`), Morning Glance (`US-17`), EMA calibration (`US-19`), Web Worker 72-hour CSP checker (`US-18`), Nightly Reset (`US-20`), Classroom Privacy Mode (`SEC-05`), and the Capacitor unsigned `.ipa` GitHub Actions workflow (`EN-04`) for personal iPhone sideloading. Milestone 3 (`R3`) finishes `/privacy` disclosures, anonymized beta consent, and OWASP ASVS L1 hardening ahead of the 2-week campus PWA beta across iPhone, Android, and laptops.

### Capacity check

| Question | Answer |
|---|---|
| How many Must-have stories, and their total size? | There are 31 Must-have stories across Milestones R1-R3: 24 Small (`S`, 2 dev-days each = 48 dev-days) and 7 Medium (`M`, 4 dev-days each = 28 dev-days), totaling 76 dev-days (50 dev-days in R1, 20 dev-days in R2, and 6 dev-days in R3). |
| Do the Must-haves fit in about 60% of our time? | Yes under `A6` (1 solo developer x 4 focused dev-days/week across a 33-week reference horizon = 132 dev-days). All 31 Must-haves take 76 / 132 = 57.6% of total capacity, safely below the 60% ceiling. Adding all 7 Should-haves (5 `S` + 2 `M` = 18 dev-days) brings Must + Should to 94 / 132 = 71.2%, leaving 38 dev-days for PR self-review, cross-browser QA, sideloaded `.ipa` checks, heavy exam weeks, and the 2-week campus PWA beta. |
| Do the Release 1 stories form one complete path through the core workflow? | Yes. Section 7 confirms Milestone R1 crosses every journey column as an offline-first PWA ($0): Set up (`EN-01`..`EN-03`, `EN-05`, `EN-06`, `US-01`, `US-02`) -> Capture (`US-03`, `US-04`, `US-05`) -> Decide now (`US-06`, `US-07`, `US-08`, `US-10`) -> Do & recover (`US-11`, `US-08`) -> Handle changes (`US-12`) -> Wake & reflect (`US-08` bedtime Nightly Reset card) -> Trust & privacy (`SEC-01`..`SEC-04`). |
| Are all L-sized Must-have stories split? | Yes. Zero Must-have stories are sized `L`. Remaining `L` items (`US-21` native widgets, `US-23` OCR, paid native store build with OS wake alarms, Cloud sync, and Won't items) stay out of committed milestones until split. |

## 9. Definition of done

- [ ] All acceptance criteria and Given-When-Then scenarios for the story pass, and all pure algorithm functions (Layer 1 gap finder, Layer 2 triage/guardrails, Layer 3a CSP, Layer 3b EMA) have automated Vitest unit tests with deterministic fixtures running on Linux.
- [ ] Code changes are merged from a dedicated feature branch through a self-reviewed pull request checklist with all CI checks (`ESLint`, `tsc --noEmit`, Vitest, `npm audit`, secret scan, `npm run build` PWA check) green.
- [ ] The feature is verified in mobile Safari (iPhone PWA) and a desktop/Android Chromium browser, plus the personal sideloaded Capacitor `.ipa` from Milestone R2 onward.
- [ ] Logs and error handlers contain zero PII (`SEC-02`), production builds make zero unexpected outbound network requests after asset caching (`NFR-07`, `Content-Security-Policy: connect-src 'none'`), and any new file parser or browser permission updates the threat model (`EN-05`).
- [ ] Any Dexie/IndexedDB schema change includes a tested upgrade migration from the previous version and verifies pre-upgrade snapshot recovery (`NFR-08`).
- [ ] All user-facing UI copy is reviewed against `NFR-10` (zero red overdue walls, streak counts, or loss-framed task pressure).
- [ ] Core web and mobile accessibility checks pass: WCAG AA contrast, 200% browser zoom/text scaling, touch targets `>= 44px`, keyboard navigation, and screen-reader ARIA labels (`NFR-09`).
- [ ] Every newly added npm package passes a license review and `npm audit` with zero unresolved high/critical findings, and fonts/assets stay self-hosted.
- [ ] Data storage, masking, JSON backup/restore, and deletion behavior complies with Republic Act No. 10173 (`F20`) and matches `/privacy` disclosures (`SEC-07`).
- [ ] Project documentation (`README.md`, schema notes, and relevant ADRs) is updated for any new setup step, HTTP header, or architectural decision.

## 10. Traceability table

| Story | Problem or goal it addresses | Source finding(s) | Test cases (Week 9) |
|---|---|---|---|
| EN-01 | Scaffold Vite + React + TS PWA on Linux for $0 launch + ADR-001 | F12, F13, P5 | [Leave blank for now] |
| EN-02 | Enforce solo PR self-review, CI, PWA build, and secret/CVE checks | F24 | [Leave blank for now] |
| EN-03 | Provide offline Dexie 9-table schema, UTC handling, and 72h expander | F13, B1, P5 | [Leave blank for now] |
| EN-04 | Compile personal Capacitor unsigned `.ipa` via GitHub Actions for $0 | F12, P4, P5 | [Leave blank for now] |
| EN-05 | Document PWA/Capacitor threats, data sensitivity, and XSS/CSP rules | F20, F24, F25 | [Leave blank for now] |
| EN-06 | Validate student needs, Clock handoff, and offline PWA assumptions | A1, A2, A3, A4, A5 | [Leave blank for now] |
| US-01 | Eliminate blank-form friction in sleep anchor setup | F7, F8, F14 | [Leave blank for now] |
| US-02 | Deliver a live recommendation in under 60s with no account wall | F15, F16 | [Leave blank for now] |
| US-03 | Capture study tasks and errands fast with defaults and tiny cues | F1, F3, F9, F14, F17 | [Leave blank for now] |
| US-04 | Space large exams and projects into manageable daily sessions | F3, F6, F19 | [Leave blank for now] |
| US-05 | Record fixed weekly classes and commitments for gap finding | F4, F13 | [Leave blank for now] |
| US-06 | Match triage to live energy, device/location context, and free gap | F4, F13 | [Leave blank for now] |
| US-07 | Limit Now decisions to 3 ranked cards with honest time-fit scoring | F2, F3, F4, F11, F13 | [Leave blank for now] |
| US-08 | Prevent late-night burnout and prompt breaks after heavy focus | F7, F11 | [Leave blank for now] |
| US-10 | Keep acting on or snoozing cards to one thumb-zone tap with undo | F1, F11 | [Leave blank for now] |
| US-11 | Run background-safe focus sessions and capture partial progress | F1, F5 | [Leave blank for now] |
| US-12 | Recover sudden free gaps when classes are canceled or delayed | F4, F13 | [Leave blank for now] |
| US-15 | Advise anchor wake time with honest Clock handoff in a PWA | F8, F12, F22 | [Leave blank for now] |
| US-17 | Respect post-wake sleep inertia with a read-only Morning Glance | F8 | [Leave blank for now] |
| US-18 | Surface 48-72h deadline cliffs calmly off the main thread | F6, F13, F19 | [Leave blank for now] |
| US-19 | Correct student planning fallacy via per-course EMA calibration | F5 | [Leave blank for now] |
| US-20 | Close the day calmly without streaks or guilt-based overdue walls | F1, F7 | [Leave blank for now] |
| US-25 | Collect informed, anonymized beta metrics without exposing text | F20, F23 | [Leave blank for now] |
| SEC-01 | Protect offline PWA persistence and enforce strict HTTP CSP headers | F20, F23, F24 | [Leave blank for now] |
| SEC-02 | Keep personal titles out of logs and verify zero-network releases | F13, F20, F24 | [Leave blank for now] |
| SEC-03 | Give students a complete two-step local data wipe | F20 | [Leave blank for now] |
| SEC-04 | Provide local JSON backup export and restore against browser eviction | F18, F20, F24 | [Leave blank for now] |
| SEC-05 | Hide sensitive titles in classroom tabs, cards, and notifications | F21 | [Leave blank for now] |
| SEC-06 | Defer permissions and Home Screen install prompts until value is shown | F22 | [Leave blank for now] |
| SEC-07 | Provide hosted `/privacy` policy and RA 10173 notice | F20, F23 | [Leave blank for now] |
| SEC-08 | Harden PWA against OWASP ASVS L1, XSS, CVEs, and `.ipa` secret leaks | F23, F24 | [Leave blank for now] |

Gaps found: All 31 Must-have stories trace to blueprint findings, literature, security standards, platform docs, or explicit assumptions. Primary student interview evidence is still open and tracked under `EN-06`.

## 11. Validation

### Architecture and scope review

| Problem found | Story or requirement | How we fixed it |
|---|---|---|
| Blueprint Section 5 defined time fit as `T = min(1.0, remaining / gap)`, which gave tasks longer than the available gap a full `1.0` score instead of penalizing overflow. | `US-07` | Changed time fit to `T = min(remaining, gap) / max(remaining, gap)` so exact fits score highest, while overflowing or heavy tasks still get wrapped cleanly as 15-20m starter sprints. |
| The attached UX video recommended loss-aversion threat copy ("show what they will lose"), which conflicts directly with the anti-guilt thesis in `F1`. | `F18`, `NFR-10`, Rank 46 | Rejected loss framing for all task, deadline, and missed-session screens, and restricted cautionary wording strictly to neutral backup/erase confirmation dialogs (`SEC-03`). |
| Both the Now screen and the wake-up alarm started as oversized `L` epics mixing UI, algorithm scoring, and platform integration. | `US-06`..`US-10`, `US-15`..`US-17` | Split the Now screen into five `S`/`M` stories by workflow step and split morning functionality into wake-time advisor (`US-15`), early-class jetlag logic (`US-16`), and Morning Glance (`US-17`). |
| `fixed_blocks` stores recurring `day_of_week` rows (`0-6`), which cannot feed a rolling 72-hour CSP solver directly without concrete calendar intervals. | `EN-03`, `US-18` | Added an explicit weekly-to-dated 72-hour block expander (incorporating `block_exceptions` and local DST boundaries) to `EN-03`. |
| Blueprint Section 5 pseudocode mixed datetime objects (`now`, `bedtime_cutoff`) with raw minute integers (`>= 10`) in `compute_free_gaps`. | `EN-03`, `NFR-05` | Standardized storage on UTC ISO-8601 strings and explicit minute/epoch-minute arithmetic in `EN-03` before building Layer 1. |
| Backtracking CSP search over 72 hours has exponential worst-case runtime on heavily loaded weeks and could freeze the UI thread. | `US-18`, `NFR-03` | Moved CSP execution into a Web Worker and added a hard 30 ms / 10,000-node budget that falls back to an earliest-deadline-first overflow estimate. |
| Shipping a paid App Store binary ($99/year) excluded Android classmates and required paid signing, while PWAs cannot ring locked alarms and free Apple IDs strip WidgetKit App Groups. | `F12`, `US-15`, `US-21`, `SEC-04`, `EN-01`, `EN-04`, Rank 42 | Pivoted v1 to a $0 PWA-first stack (Vite + React + TS + Dexie IndexedDB) for iPhone, Android, and laptops plus a personal Capacitor unsigned `.ipa` via GitHub Actions `macos-latest`. Converted `US-15` into an honest wake-time advisor + Clock handoff, deferred `US-21` and paid native alarms to Later, and promoted `SEC-04` (JSON export/restore) to Must-have to mitigate Safari storage eviction. |

### Stakeholder walk-through

| Stakeholder | Date | What they said | What we changed |
|---|---|---|---|
| Not yet conducted; planned after `EN-06` (TBD) | TBD | Pending first round of 3-5 college student interviews (Android and iPhone) and prototype walk-throughs. | TBD after `EN-06` completion. |

## 12. Open questions before starting Milestone R1

1. Which free static host will publish the PWA (Cloudflare Pages, Vercel, or Netlify; these allow custom HTTP security headers like `Content-Security-Policy`, whereas GitHub Pages cannot set custom response headers)?
2. Which sideloading tool will you use on your iPhone for the R2 GitHub Actions unsigned `.ipa` (SideStore for on-device Wi-Fi refresh, AltStore, or Sideloadly)?
3. Will the GitHub repository be public (unlimited free GitHub Actions macOS minutes for unsigned `.ipa` builds) or private (limited free macOS minutes because macOS runners carry a 10x minute multiplier)?
4. Is single-device offline storage with JSON export/restore (`SEC-04`) acceptable to interviewed classmates (`EN-06`), or will cloud sync need to move earlier?
5. Is this backlog also a university course deliverable with fixed dates, or used purely as your independent shipping guide?

## 13. Member contribution record

| Member | Interviews or analysis | Stories, criteria, or use case | Review or validation |
|---|---|---|---|
| sire | Pending (`EN-06`) | Blueprint author; backlog review pending | Pending |

## 14. References

Albulescu, P., Macsinga, I., Rusu, A., Sulea, C., Bodnaru, A., & Tulbure, B. T. (2022). "Give me a break!" A systematic review and meta-analysis on the efficacy of micro-breaks for increasing well-being and performance. *PLOS ONE*, 17(8), e0272460. https://doi.org/10.1371/journal.pone.0272460

Android Developers. (2026). *Schedule alarms*. https://developer.android.com/develop/background-work/services/alarms/schedule

Apple Inc. (2026). *App Store Review Guidelines*. https://developer.apple.com/app-store/review/guidelines/

Buehler, R., Griffin, D., & Ross, M. (1994). Exploring the "planning fallacy": Why people underestimate their task completion times. *Journal of Personality and Social Psychology*, 67(3), 366-381. https://doi.org/10.1037/0022-3514.67.3.366

Cepeda, N. J., Pashler, H., Vul, E., Wixted, J. T., & Rohrer, D. (2006). Distributed practice in verbal recall tasks: A review and quantitative synthesis. *Psychological Bulletin*, 132(3), 354-380. https://doi.org/10.1037/0033-2909.132.3.354

Chang, Y.-K., Chu, C.-H., Wang, C.-C., Wang, Y.-C., Song, T.-F., Tsai, C.-L., & Etnier, J. L. (2015). Dose-response relation between exercise duration and cognition. *Medicine & Science in Sports & Exercise*, 47(1), 159-165. https://doi.org/10.1249/MSS.0000000000000383

Cialdini, R. B. (2021). *Influence, new and expanded: The psychology of persuasion*. Harper Business.

Dexie.js. (2026). *Dexie.js IndexedDB documentation*. https://dexie.org/

Gollwitzer, P. M., & Sheeran, P. (2006). Implementation intentions and goal achievement: A meta-analysis of effects and processes. *Advances in Experimental Social Psychology*, 38, 69-119. https://doi.org/10.1016/S0065-2601(06)38002-1

Horvitz, E. (1999). Principles of mixed-initiative user interfaces. In *Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI '99)* (pp. 159-166). ACM. https://doi.org/10.1145/302979.303030

Hu, C., Shimane, D., Nakahara, K., & Takeda, M. (2026). Region and frequency specific cortical recovery from sleep inertia following a deep NREM afternoon nap. *Communications Biology*. https://doi.org/10.1038/s42003-026-11356-9

Ionic. (2026). *Capacitor documentation*. https://capacitorjs.com/

Iyengar, S. S., & Lepper, M. R. (2000). When choice is demotivating: Can one desire too much of a good thing? *Journal of Personality and Social Psychology*, 79(6), 995-1006. https://doi.org/10.1037/0022-3514.79.6.995

Johnson, E. J., & Goldstein, D. (2003). Do defaults save lives? *Science*, 302(5649), 1338-1339. https://doi.org/10.1126/science.1091721

Kahneman, D., & Tversky, A. (1979). Prospect theory: An analysis of decision under risk. *Econometrica*, 47(2), 263-291. https://doi.org/10.2307/1914185

Masicampo, E. J., & Baumeister, R. F. (2011). Consider it done! Plan making can eliminate the cognitive effects of unfulfilled goals. *Journal of Personality and Social Psychology*, 101(4), 667-683. https://doi.org/10.1037/a0024192

Nahum-Shani, I., Smith, S. N., Spring, B. J., Collins, L. M., Witkiewitz, K., Tewari, A., & Murphy, S. A. (2018). Just-in-Time Adaptive Interventions (JITAIs) in mobile health: Key components and design principles for ongoing health behavior support. *Annals of Behavioral Medicine*, 52(6), 446-462. https://doi.org/10.1007/s12160-016-9830-8

Norton, M. I., Mochon, D., & Ariely, D. (2012). The IKEA effect: When labor leads to love. *Journal of Consumer Psychology*, 22(3), 453-460. https://doi.org/10.1016/j.jcps.2011.08.002

Nunes, J. C., & Dreze, X. (2006). The endowed progress effect: How artificial advancement increases effort. *Journal of Consumer Research*, 32(4), 504-512. https://doi.org/10.1086/500480

Okano, K., Kaczmarzyk, J. R., Dave, N., Gabrieli, J. D. E., & Grossman, J. C. (2019). Sleep quality, duration, and consistency are associated with better academic performance in college students. *npj Science of Learning*, 4, 16. https://doi.org/10.1038/s41539-019-0055-z

OWASP Foundation. (2026). *OWASP Application Security Verification Standard (ASVS)*. https://asvs.owasp.org/

OWASP Foundation. (2026). *OWASP Mobile Application Security Verification Standard (MASVS)*. https://mas.owasp.org/MASVS/

Republic Act No. 10173, Data Privacy Act of 2012 (Philippines). https://privacy.gov.ph/data-privacy-act/

Samani, A., & Heath, M. (2018). Executive-related oculomotor control is improved following a 10-minute single-bout of aerobic exercise: Evidence from the antisaccade task. *Neuropsychologia*, 108, 73-81. https://doi.org/10.1016/j.neuropsychologia.2017.11.029

Sirois, F., & Pychyl, T. (2013). Procrastination and the priority of short-term mood regulation: Consequences for future self. *Social and Personality Psychology Compass*, 7(2), 115-127. https://doi.org/10.1111/spc3.12011

Steel, P. (2007). The nature of procrastination: A meta-analytic and theoretical review of quintessential self-regulatory failure. *Psychological Bulletin*, 133(1), 65-94. https://doi.org/10.1037/0033-2909.133.1.65

Steel, P., & Konig, C. J. (2006). Integrating theories of motivation. *Academy of Management Review*, 31(4), 889-913. https://doi.org/10.5465/amr.2006.22527462

Tewari, A., & Murphy, S. A. (2017). From ads to interventions: Contextual bandits in mobile health. In J. M. Rehg, S. A. Murphy, & S. Kumar (Eds.), *Mobile Health* (pp. 495-517). Springer.

UX Peak. (2026). *UX psychology principles video transcript* [YouTube video transcript; exact video title and URL not recorded].

Wittmann, M., Dinich, J., Merrow, M., & Roenneberg, T. (2006). Social jetlag: Misalignment of biological and social time. *Chronobiology International*, 23(1-2), 497-509. https://doi.org/10.1080/07420520500545979

Zimmerman, B. J. (2002). Becoming a self-regulated learner: An overview. *Theory Into Practice*, 41(2), 64-70. https://doi.org/10.1207/s15430421tip4102_2

## 15. Team AI use declaration

Select one option:

- [ ] No generative AI tools were used by any member in preparing this submission.
- [x] One or more members used generative AI tools. Details are provided below.

| Member who used AI | Tool | Purpose and sections assisted | How output was checked or revised |
|---|---|---|---|
| sire (Solo developer) | Antigravity (Claude Opus / Gemini) | Drafted and re-baselined the full solo PWA-first + personal Capacitor `.ipa` product backlog (Sections 1-16) from `pulseplan_v2_blueprint.md`, the UX video transcript, Capacitor/Dexie docs, and OWASP security guidelines | Pending solo developer review |

### Main prompts or interaction summary

Provided `pulseplan_v2_blueprint.md`, an example product backlog template, and a UX psychology video transcript, then confirmed a $0 solo PWA-first approach (Vite + React + TypeScript + Dexie IndexedDB) for public publishing paired with a personal Capacitor unsigned `.ipa` for iPhone sideloading.

We acknowledge that AI-generated suggestions are not evidence of actual stakeholder interviews, feedback, or verified user needs. Every finding in Section 2 is currently grounded in published literature, platform standards, or the blueprint, and primary student evidence (`EN-06`) and walk-throughs (Section 11) remain pending until conducted with real students. We remain responsible for the accuracy and explainability of this document.

## 16. Team confirmation

I confirm that this document reflects the agreed-upon solo product backlog once reviewed.

| Member | Reviewed final version |
|---|---|
| sire | Pending |

## Readiness checklist

- [ ] Primary student interviews (`EN-06`) cover at least two student groups, with sources coded and no personal information.
- [x] The needs table has at least 8 findings (25 recorded), each labelled F, Q, or C.
- [x] Assumptions are recorded separately from evidence.
- [x] Every user, security, and enabler story has a real role, a "so that" benefit, and linked source findings.
- [x] Large epics are split, and 4 story rewrites are recorded with reasons.
- [x] Every named story has at least 3 acceptance criteria, including an unhappy path.
- [x] Every Must-have story (31 total) has 2 Given-When-Then Gherkin scenarios (62 scenarios total).
- [x] Quality requirements and constraints (11 total) use EARS patterns.
- [x] One use case (`UC-01`) includes a Mermaid diagram, a main success scenario, and 4 extensions.
- [x] The story map has a Release 1 line that crosses every journey stage.
- [x] Every story has a MoSCoW label and size, and the ordered backlog has 48 unique ranks with no ties under Continuous Kanban Milestones.
- [x] Must-haves fit below 60% of solo developer capacity (76 / 132 = 57.6%), and Won't-have items are kept in the backlog.
- [x] A ship-ready solo PWA + Capacitor Definition of Done (including OWASP ASVS L1, privacy, cross-browser QA, and accessibility) is included.
- [x] The traceability table covers all 31 Must-have stories.
- [x] Blueprint, UX, and PWA + personal `.ipa` scope review fixes are logged in Section 11.
- [ ] Stakeholder walk-through is conducted and logged in Section 11 after `EN-06`.
- [x] References and AI use are declared honestly.
- [ ] Solo developer has reviewed and confirmed Section 16, and the final file is committed to the project repository.
