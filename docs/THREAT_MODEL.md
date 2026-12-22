# Threat model (STRIDE-lite)

**Status:** Active for Release 1 through Release 3 (`EN-05`, Issue #3)
**Last updated:** 2026-12-22
**Owner:** Solo developer (`imahackre`)

## System scope and trust boundaries

Raquo v1 runs client-side with zero backend API, zero user accounts, and zero third-party telemetry. Every planning calculation (Layer 1 gap finding, Layer 2 triage scoring, Layer 3a 72-hour CSP search in a Web Worker, and Layer 3b EMA calibration) runs on the student's device against a local Dexie.js IndexedDB database.

The v1 deployment has two packaging targets and four trust boundaries:

1. **Static HTTPS host to browser runtime (Public PWA):** The Vite 6, React 19, and TypeScript bundle is served over HTTPS as static files, precached by a Service Worker, and run inside mobile Safari (iPhone), mobile Chrome (Android), or desktop browsers.
2. **Local browser storage boundary:** All 9 tables live inside origin-scoped IndexedDB (Dexie.js), plus lightweight UI flags in `localStorage` and `sessionStorage`. Storage is unencrypted at the application layer and relies on OS device encryption and browser origin isolation.
3. **Untrusted local file input boundary:** Students can import `.ics` class timetables (`US-22`) and JSON backup files (`SEC-04`) from the local filesystem or share sheet. Every imported byte is untrusted input.
4. **Personal Capacitor iOS wrapper and CI build boundary (`EN-04`):** For personal iPhone use, Capacitor wraps the compiled `dist/` bundle inside an unsigned `.ipa` built on GitHub Actions `macos-latest` with `CODE_SIGNING_ALLOWED=NO`. No Apple ID, signing certificate, or provisioning profile enters Git or CI secrets.

## Assets to protect

- **Free-text personal notes:** `tasks.title`, `tasks.first_tiny_step`, `goals.title`, `fixed_blocks.title`, and `courses.name` can include health errands, counseling visits, exam anxiety notes, or personal appointments.
- **Daily routine and location patterns:** Weekly `fixed_blocks`, `block_exceptions`, `location_tag`, `target_bedtime`, and `anchor_wake_*` show when a student sleeps, leaves home, or attends campus classes.
- **Behavioral study logs:** `triage_sessions`, `task_events`, and `nightly_reflections` record energy levels, focus duration, snooze counts, and daily blockers.
- **Availability of local study state:** Sudden IndexedDB loss before an exam week breaks trust in an offline-only tool.
- **Repository and build supply chain:** Source code, `package-lock.json`, and GitHub Actions workflows must remain free of committed tokens, malicious dependencies, or tampered build outputs.

## Threat register

| ID | Surface | STRIDE | Concrete threat | Impact | Mitigation and backlog control |
|---|---|---|---|---|---|
| TM-01 | IndexedDB and Safari 7-day ITP eviction | Denial of Service | iOS Safari purges script-writable storage in regular browser tabs after 7 days without interaction, wiping local tasks and class schedules. | Total loss of local study state on iPhone. | Call `navigator.storage.persist()` where supported, detect non-standalone Safari tabs, show a non-nagging Add to Home Screen guide (`SEC-01`, `SEC-06`), and ship atomic JSON export and restore (`SEC-04`). |
| TM-02 | Shared or unattended device storage | Information Disclosure, Tampering | Another person with physical access to an unlocked laptop or phone opens the browser tab, reads private errands, or alters records. | Exposure or alteration of personal tasks and schedule. | Provide a two-step `Erase All Data` control wiping IndexedDB, `localStorage`, `sessionStorage`, and Service Worker caches (`SEC-03`), default `Classroom Privacy Mode` ON (`SEC-05`), and offer optional offline `App Lock` (`US-24`). |
| TM-03 | Mid-migration schema failure | Denial of Service, Tampering | A Dexie schema upgrade throws midway on a student's device and leaves tables half-migrated or unreadable. | Corrupted local database on startup. | Keep deterministic Dexie migrations tested in Vitest, preserve the pre-upgrade data snapshot on failure, and present a JSON recovery download (`EN-03`, `NFR-08`). |
| TM-04 | DOM-XSS from user input or imported files | Tampering, Elevation of Privilege | Crafted text in a task title, imported `.ics` calendar (`US-22`), or JSON backup (`SEC-04`) injects script tags or event handlers into the DOM. | Arbitrary JavaScript execution inside the PWA origin and full read/write access to IndexedDB. | Render user strings through React text escaping with zero `dangerouslySetInnerHTML`, `innerHTML`, or `eval`; enforce strict `Content-Security-Policy` blocking inline scripts (`SEC-01`, `SEC-08`); strip HTML/markup on `.ics` import (`US-22`). |
| TM-05 | Malicious or oversized `.ics` / JSON imports | Denial of Service, Tampering | A crafted `.ics` file with recursive `RRULE` rules or an oversized JSON backup freezes the browser tab, fills storage quota, or injects unexpected fields. | App crash, quota exhaustion, or schema pollution. | Cap `.ics` imports at 1 MB and 500 events with weekly `RRULE` support only (`US-22`); enforce a 5 MB pre-parse cap, schema-version check, allowlist row reconstruction (stripping unknown and `__proto__` keys), and a single atomic 9-table Dexie restore transaction in `src/db/backup.ts` (`SEC-04`). |
| TM-06 | Classroom bystander shoulder-surfing | Information Disclosure | Classmates see sensitive errand titles ("Pick up prescription", "Counseling") on a laptop screen, browser tab title, or local notification banner. | Embarrassment or leakage of private personal tasks in public. | Keep `Classroom Privacy Mode` ON by default: `<title>` stays `Raquo`, notifications use generic labels (`Study block (35m)`), and Now/Backlog headers have a 1-tap `Hide titles` toggle (`SEC-05`, `NFR-04`). |
| TM-07 | Third-party CDNs, fonts, trackers, and logs | Information Disclosure | Bundled remote fonts, analytics scripts, or verbose error logs leak IP addresses, usage habits, or free-text task titles to outside parties. | Unconsented tracking and PII exposure in logs or network traffic. | Self-host all fonts and icons, ship zero ad or analytics SDKs, enforce `Content-Security-Policy: connect-src 'none'` by default, scrub user strings from logs, and verify zero outbound requests over a 10-minute session (`SEC-01`, `SEC-02`, `NFR-07`). |
| TM-08 | Opt-in error telemetry and beta exports | Information Disclosure | A beta research export (`US-25`) or optional crash report (`EN-07`) accidentally includes `tasks.title`, `first_tiny_step`, `courses.name`, or `fixed_blocks.title`. | Leakage of student-entered PII outside the device. | Keep both features opt-in and OFF by default; whitelist only anonymized IDs, timestamps, tags, and numeric durations in beta exports (`US-25`); run a client-side PII scrubber with unit tests on error payloads (`EN-07`). |
| TM-09 | Capacitor iOS WebView and unsigned `.ipa` CI | Tampering, Information Disclosure | A misconfigured WebView loads remote HTTP content, a compromised npm dependency runs during build, or an Apple signing key is committed to Git. | Code execution inside the iOS sandbox or compromised developer credentials. | `capacitor.config.ts` keeps `server.url` unset so WKWebView loads strictly from bundled local `dist/` files inside the sandboxed iOS container with zero external URL loading (`SEC-01`, verified by `scripts/verify-ios-config.test.mjs`); `src/main.tsx` skips Service Worker registration inside `capacitor://`; `.github/workflows/build-ios-ipa.yml` runs with `permissions: contents: read`, verifies `dist/` via `verify:privacy`, builds unsigned with `CODE_SIGNING_ALLOWED=NO` and zero Apple secrets (`EN-04`, `SEC-08`); CI enforces `gitleaks` secret scanning and `npm audit --audit-level=high` (`EN-02`). |
| TM-10 | Future cloud sync and accounts (Post-v1, Rank 43) | Spoofing, Tampering, Information Disclosure, Repudiation | Adding accounts or multi-device sync introduces server-side data breaches, cross-user query leaks, stolen tokens, and RA 10173 breach obligations. | Server-wide exposure of student timetables and personal tasks. | Out of scope for v1. Any future sync PR is blocked until TLS 1.3 transport, per-user row-level security (RLS), short-lived auth tokens, optional client-side encryption, in-app account deletion, and updated `/privacy` terms are designed and reviewed. |

## Security controls baseline

- **HTTP response headers (`SEC-01`, `SEC-08`):** `public/_headers` (Cloudflare Pages) and `vercel.json` (Vercel) serve the public PWA over HTTPS (`Strict-Transport-Security: max-age=31536000; includeSubDomains`) with document `Content-Security-Policy` (`default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'none'; worker-src 'self'; manifest-src 'self'; object-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'self'`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy` disabling unused hardware APIs, `X-Frame-Options: DENY`, and `Cross-Origin-Opener-Policy: same-origin`. Only `/sw.js` uses `connect-src 'self'` (with `Cache-Control: no-cache`) so Workbox can precache same-origin static assets offline while blocking all external hosts. `vite.config.ts` mirrors these headers on `npm run preview` (without HSTS so local LAN HTTP testing works), and `scripts/verify-zero-network.mjs` enforces `dist/_headers` and zero inline HTML scripts/handlers in CI.
- **Automated CI gates (`EN-02`, `SEC-08`):** Every pull request runs `lint`, `typecheck`, `test`, `build-pwa`, `audit` (`npm audit --audit-level=high`), and `secret-scan` (`gitleaks`) under the `Protect main` ruleset. Production Vite builds strip source maps and dev hooks.
- **Privacy transparency (`SEC-07`):** The hosted `/privacy` page and in-app Settings notice must match observed DevTools network logs (`SEC-02`) before any public release.

## PR security review trigger rule

This threat model is a living gate enforced during solo self-review (`.github/PULL_REQUEST_TEMPLATE.md` and `WORKING_AGREEMENT.md` Section 5.4). Merge into `main` is held if a pull request introduces any of the following without updating `docs/THREAT_MODEL.md` and `docs/DATA_INVENTORY.md` in the same PR:

1. A new IndexedDB table, column, `localStorage` key, or exported data field.
2. A new untrusted input parser (`.ics`, JSON, CSV, image/OCR, or URL query parameters).
3. Any outbound network request, external script, remote font/CSS URL, or change to `Content-Security-Policy`.
4. Any new browser API permission (notifications, camera, WebAuthn, clipboard) or native Capacitor plugin.
5. Any change to the GitHub Actions CI or unsigned `.ipa` workflow permissions or secrets.

If a PR accidentally introduces an undocumented external asset or network call, remove the call or update this file and `/privacy` (`SEC-07`) before merging.
