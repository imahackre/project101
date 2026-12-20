# Solo working agreement: PulsePlan

- Owner: sire (GitHub username: imahackre)
- Project title: PulsePlan (working title) - Offline-First Student Life & Study Triage PWA (+ Personal Sideloaded iOS `.ipa`)
- Workflow mode: Solo Continuous Kanban + GitHub Milestones (no Scrum sprint planning)
- Effective date: 2026-12-21
- Linked specs: `pulseplan_v2_blueprint.md`, `product_backlog.md`

---

## 1. Solo ownership and operating hats

Because this is a solo repository, there is no Scrum Master, no teammate handoff, and no peer review pairing. Instead, `sire` wears three separate hats in sequence so scope changes, coding, and merge checks do not blur together inside the same pull request.

| Operating hat | Cadence | Responsibility |
|---|---|---|
| Product / Scope | Weekly (15-20 min) | Pull top-ranked items from `product_backlog.md`, protect the anti-guilt constraint (`NFR-10`), and defer `Should` or `Could` items when coursework gets heavy |
| Engineering | Daily / session | Build small, tested task branches (`< 300 LOC`) on Linux and verify changes in browser + mobile Safari/Chrome (plus sideloaded `.ipa` from R2) |
| Security & QA | Before every merge | Run the PR self-review checklist, confirm zero PII in logs (`SEC-02`) and zero outbound requests after asset caching (`NFR-07`), and enforce release gates |

AI coding assistants (such as Antigravity) can draft code, unit tests, and documentation. However, `sire` owns every line merged into `main`: every PR requires reading the full GitHub diff, running local tests on Linux, and verifying the screen or flow on real target devices before merging.

---

## 2. Locked technical stack and architecture standards

All implementation work in this repository follows the $0 stack recorded in `product_backlog.md` (`EN-01`):

| Layer | Standard |
|---|---|
| App framework | Vite + React + strict TypeScript (`strict: true`) + `vite-plugin-pwa` (offline Service Worker precaching and Web App Manifest) |
| Pure algorithm core | Layer 1 Gap Finder, Layer 2 JITAI + Triage (`T = min(remaining, gap) / max(remaining, gap)`), Layer 3a 72h CSP (Web Worker, 30 ms / 10,000-node budget + EDF fallback), and Layer 3b EMA calibrator live in pure, UI-free TypeScript modules tested locally on Linux via Vitest |
| Local storage | On-device IndexedDB via `Dexie.js` (all 9 blueprint tables and 4 compound indexes, UTC ISO-8601 timestamps, versioned migrations with pre-upgrade backup recovery per `NFR-08`, plus mandatory JSON export and restore in `SEC-04`) |
| Public PWA publishing ($0) | Free static HTTPS hosting (Cloudflare Pages, Vercel, or Netlify) enforcing strict HTTP security headers (`Content-Security-Policy` with `connect-src 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`) and self-hosted fonts/assets so classmates on iPhone, Android, and laptops can install for free |
| Personal iOS `.ipa` ($0) | Capacitor (`@capacitor/core`, `@capacitor/ios`) wrapping `dist/` into `ios/`, compiled via GitHub Actions `macos-latest` with `CODE_SIGNING_ALLOWED=NO` into `PulsePlan-unsigned.ipa` for personal sideloading via SideStore, AltStore, or Sideloadly (zero Apple IDs or signing certificates committed to Git) |
| Deferred out of v1 | Native OS wake alarms (`AlarmKit` / `AlarmManager`), native Home/Lock Screen widgets (`US-21`, blocked by stripped App Groups on free Apple IDs), paid App Store / Google Play store releases (`Rank 42`), and Cloud Sync (`Rank 43`) |

---

## 3. Cadence and flow (why Kanban replaces sprints)

Solo development does not use Scrum Sprint Planning, daily stand-ups, recorded review meetings, or Scrum Master reports. Formal sprint ceremonies exist to keep multiple developers synchronized; working alone, they add paperwork and create rigid two-week deadlines that clash with CS exam weeks, recreating the exact guilt loop PulsePlan is built to stop (`F1`, `NFR-10`).

Instead, the repository runs **Continuous Kanban** organized into three **$0 GitHub Milestones**:

| GitHub Milestone | Backlog scope | Release gate |
|---|---|---|
| `R1: Core Offline PWA MVP` | Ranks 1-23 (`EN-01`..`EN-03`, `EN-05`, `EN-06`, `US-01`..`US-14`, `SEC-01`..`SEC-04`) | Runs offline in browser and mobile Safari/Chrome for $0 (walking skeleton live by Rank 12; JSON backup/restore included) |
| `R2: Sleep Advisor, 72h CSP, Nightly Reset & Personal .ipa` | Ranks 24-33 (`US-15`..`US-20`, `US-22`, `SEC-05`, `SEC-06`, `EN-04`) | Wake-time advisor, Web Worker CSP, Nightly Reset, Classroom Privacy Mode, and GitHub Actions unsigned `.ipa` verified on `sire`'s iPhone |
| `R3: Public PWA Launch & Campus Beta` | Ranks 34-39 (`SEC-07`, `SEC-08`, `US-25`, `EN-07`, `EN-08`, optional `US-24`) | OWASP ASVS L1 header/XSS audit + `/privacy` notice verified before 2-week campus PWA beta across iPhone, Android, and laptops |

### Weekly 15-minute solo check-in (Sunday evening)

1. Review the PRs merged into `main` over the past week.
2. Check next week's CS assignments and exams, then queue only 1-2 stories in `Ready`. Zero stories closed during an exam week is normal and carries zero penalty.
3. Log any architecture change, scope cut, or discovery finding in the Obsidian vault (`[[PulsePlan]]`).

### Anti-stall rule

If a single task stays in `In progress` for more than 3 working days without a merged PR, stop coding and split it into a smaller sub-issue (or a time-boxed spike note). Small finished steps beat a week-long messy branch.

---

## 4. Pacing, sizing, and scope guardrails

- Sustainable reference pace: about 4 focused dev-days per week (16-20 hours/week alongside CS classes), flexing down during exam periods.
- Story sizes match `product_backlog.md`:
  - `S` (Small, ~2 dev-days): break into 2-4 GitHub task sub-issues of 2-4 hours each.
  - `M` (Medium, ~4 dev-days): break into 4-8 GitHub task sub-issues of 2-4 hours each.
  - `L` (Large, >6 dev-days): never move to `Ready` before splitting (`US-21` native widgets, `US-23` OCR, paid native release, Cloud sync).
- Reference pacing math: the 31 Must-have stories total 76 dev-days (57.6% of a 33-week / 132-dev-day solo reference pace). Adding all 7 Should-haves (18 dev-days) reaches 71.2%, leaving 38 dev-days for self-review, cross-browser QA, sideloading checks, exam weeks, and the 2-week campus beta.
- Scope circuit-breaker: if a milestone slips by more than 2 weeks, move `Should` and `Could` issues to the next milestone before weakening security (`SEC-*`) or anti-guilt (`NFR-10`) stories.

---

## 5. GitHub workflow and task-by-task PR policy

Every story is a parent GitHub Issue, and every engineering slice (`T-XX.Y`) gets its own short-lived branch and standalone Pull Request into `main`. Keeping PRs small even when working alone makes self-review reliable, keeps `git revert` painless if a Dexie migration or PWA change breaks offline launch, and leaves a clean history on GitHub.

### 5.1 GitHub Project Board structure

The GitHub Project Board uses five columns with a strict solo WIP limit:

1. `Backlog`: Ordered by `product_backlog.md` rank (`1..48`) with Milestone (`R1`, `R2`, `R3`, `Later`) and labels (`story`, `security`, `enabler`, `must`, `should`, `could`).
2. `Ready`: The next 1-2 stories with acceptance criteria and linked task sub-issues (`T-XX.Y`).
3. `In progress`: **Strict solo WIP limit of 1 active story and 1 active task branch at a time.** Do not open a second feature branch while one is unfinished.
4. `In review`: An open PR waiting for green GitHub Actions CI and the solo self-review pass.
5. `Done`: Squash-merged into `main`, branch deleted, and verified in mobile Safari/Chrome (plus sideloaded `.ipa` from R2).

### 5.2 Branch naming format

Always branch from an updated `main` using the story prefix (`us`, `sec`, or `en`) so IDs never collide:

```text
<story-id>-<task-id>-<short-kebab-slug>
```

Examples:
- `en01-t01.1-vite-pwa-scaffold`
- `en03-t03.1-dexie-schema-v1`
- `us07-t07.1-triage-scoring-engine`
- `sec04-t04.1-json-export-restore`
- `en04-t04.1-capacitor-unsigned-ipa-ci`

### 5.3 Commit message convention

Write granular commits in imperative mood referencing both the task sub-issue and parent story issue:

```text
<type>(<scope>): <imperative description> (<task-id>, refs #<sub-issue>, #<story-issue>)
```

Allowed types: `feat`, `fix`, `refactor`, `test`, `docs`, `chore`, `sec`.
Allowed scopes: `engine`, `db`, `now`, `focus`, `capture`, `onboarding`, `wake`, `pwa`, `ios`, `privacy`, `ci`, `docs`.

Examples:
- `feat(engine): implement min-over-max time fit scoring (T-07.1, refs #24, #10)`
- `test(db): add DST transition cases to 72h block expander (T-03.2, refs #11, #04)`
- `sec(privacy): enforce connect-src none and strip titles from logs (T-02.1, refs #16, #07)`

### 5.4 Task-by-task PR and sub-issue linking protocol

1. **PR size cap:** Keep every PR under ~300 LOC (50-150 LOC typical). Split larger tasks into sequential PRs.
2. **Intermediate task PRs (`T-XX.1`, `T-XX.2` before the final task):**
   - Title: `feat: [<task-id>] <short description> (#<sub-issue>)`
   - Body must include:
     ```text
     Closes #<sub-issue>
     Refs #<story-issue>
     ```
   - Never write `Closes #<story-issue>` on an intermediate task PR so the parent story stays open until all tasks finish.
3. **Final task PR of the story (`T-XX.Z`):**
   - Title: `feat: [<task-id>] <final deliverable> (Closes #<sub-issue>, #<story-issue>)`
   - Body must include:
     ```text
     Closes #<sub-issue>
     Closes #<story-issue>
     ```
   - Confirm every sub-issue, acceptance criterion, and Definition of Done item passes before merging.
4. **Solo self-review protocol:**
   - Wait for all GitHub Actions CI checks (`lint`, `typecheck`, `test`, `audit`, `secret-scan`, `build-pwa`) to turn green.
   - Step away for at least 10 minutes (or until the next session for security or Dexie migration PRs), then read the full diff inside GitHub's Files Changed tab.
   - Complete the PR self-review checklist and smoke-test on desktop Chromium and iPhone Safari PWA (plus the sideloaded Capacitor `.ipa` from R2 onward).
   - Merge via **Squash and Merge** and let GitHub auto-delete the branch. Keep `main` PR-only via branch ruleset.

### 5.5 Step-by-step task lifecycle (Solo SOP)

1. `git checkout main && git pull origin main`
2. `git checkout -b <story-id>-<task-id>-<slug>`
3. Build the slice, run Vitest, typecheck, and `npm run build` on Linux, and smoke-test in mobile Safari/Chrome PWA (plus sideloaded `.ipa` from R2).
4. Commit with `refs #<sub-issue>, #<story-issue>`, push the branch, and open a PR targeting `main` using `Closes #<sub-issue>` (plus `Refs` or `Closes #<story-issue>`). Move the card to `In review`.
5. Wait for green CI, take a short cooling-off break, read the full diff on GitHub, and tick the self-review checklist.
6. Squash and Merge into `main`, confirm the branch is deleted, and pull the next task sub-issue (or move the parent story to `Done`).

### 5.6 Minimal GitHub repository setup (`EN-02`)

Configure these settings when initializing the GitHub repository:

- Branch ruleset on `main`: require pull requests and passing CI status checks (`lint`, `typecheck`, `test`, `audit`, `secret-scan`, `build-pwa`), leave "require approving review from another user" disabled (solo repo), and restrict merges to Squash and Merge with automatic branch deletion.
- Issue labels: `story`, `security`, `enabler`, `must`, `should`, `could`, `bug`.
- Milestones: `R1: Core Offline PWA MVP`, `R2: Sleep Advisor, 72h CSP, Nightly Reset & Personal .ipa`, `R3: Public PWA Launch & Campus Beta`.
- Copy Section 7 into `.github/PULL_REQUEST_TEMPLATE.md`.

---

## 6. Non-negotiable Definition of Done (DoD)

A story or task moves to `Done` only when every applicable item passes (matching `product_backlog.md` Section 9):

- [ ] All acceptance criteria and Given-When-Then scenarios pass, and all pure algorithm functions (Layer 1 gap finder, Layer 2 triage/guardrails, Layer 3a CSP, Layer 3b EMA) have deterministic Vitest unit tests passing on Linux.
- [ ] Code is merged from a feature branch through a self-reviewed PR with green CI (`ESLint`, `tsc --noEmit`, Vitest, `npm audit`, secret scan, `npm run build` PWA check).
- [ ] The feature is verified in mobile Safari (iPhone PWA) and a desktop/Android Chromium browser, plus the personal sideloaded Capacitor `.ipa` from Milestone R2 onward.
- [ ] Logs and error handlers contain zero PII (`SEC-02`), production builds make zero unexpected outbound network requests after asset caching (`NFR-07`, `Content-Security-Policy: connect-src 'none'`), and any new file parser or browser permission updates the threat model (`EN-05`).
- [ ] Any Dexie/IndexedDB schema change includes a tested upgrade migration from the previous version and verifies pre-upgrade snapshot recovery (`NFR-08`).
- [ ] All user-facing copy passes `NFR-10` (zero red overdue walls, streak counters, or loss-framed task pressure).
- [ ] Core web and mobile accessibility checks pass: WCAG AA contrast, 200% browser zoom/text scaling, touch targets `>= 44px`, keyboard navigation, and screen-reader ARIA labels (`NFR-09`).
- [ ] Every newly added npm package passes license review and `npm audit` with zero unresolved high or critical findings, and fonts/assets stay self-hosted.
- [ ] Data storage, masking, JSON backup/restore, and deletion comply with Republic Act No. 10173 (`F20`) and match `/privacy` disclosures (`SEC-07`).
- [ ] Documentation (`README.md`, schema notes, and relevant ADRs) is updated for any new setup step, HTTP header, or architecture decision.

---

## 7. GitHub PR self-review template

Copy this block into `.github/PULL_REQUEST_TEMPLATE.md` during `EN-02`:

```markdown
## Linked issues
<!-- Intermediate task: Closes #<sub-issue> and Refs #<story-issue> -->
<!-- Final task of story: Closes #<sub-issue> and Closes #<story-issue> -->
Closes #
Refs #

## Summary
- What changed:
- Why:

## Verification
- [ ] Local Linux checks passed (`lint`, `tsc --noEmit`, Vitest, `npm run build`)
- [ ] Verified in mobile Safari (iPhone PWA) and Chromium (plus sideloaded `.ipa` if R2+)

## Solo self-review checklist
- [ ] Diff is small (< 300 LOC) and read line-by-line in GitHub Files Changed
- [ ] Zero PII (task titles, courses, reflections) logged (`SEC-02`) and zero outbound requests after asset caching (`NFR-07`)
- [ ] Zero `dangerouslySetInnerHTML` / unsafe HTML sinks and zero external font/tracker URLs
- [ ] Zero red overdue states, streaks, or loss-framed task copy (`NFR-10`)
- [ ] If Dexie/IndexedDB schema changed, upgrade migration and pre-upgrade backup recovery were tested (`NFR-08`)
- [ ] If a new dependency, parser, or browser permission was added, `npm audit` and `EN-05` threat model were updated
```
