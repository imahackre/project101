# ADR-001: PWA-first stack with personal Capacitor unsigned `.ipa`

- Status: Accepted
- Date: 2026-12-21
- Owner: sire (`imahackre`)
- Related stories: `EN-01`, `EN-03`, `EN-04`, `US-15`, `US-21`, `SEC-01`, `SEC-04`

## Context

PulsePlan is being built solo on a Linux workstation by a computer science student who owns a physical iPhone and wants to publish the app to classmates across iPhone, Android, and laptops at $0 cost. The app must run offline in campus Wi-Fi dead zones, keep all personal schedules and task titles off third-party servers, and keep maintenance small enough for one developer alongside coursework.

## Decision

Build PulsePlan as an offline-first Progressive Web App using **Vite + React + strict TypeScript + `vite-plugin-pwa`**, storing all 9 blueprint tables in **IndexedDB via Dexie.js** (`EN-03`), with all three algorithm layers in pure, UI-free TypeScript modules tested locally on Linux via **Vitest**.

For public distribution, deploy the static PWA to free HTTPS hosting (Cloudflare Pages, Vercel, or Netlify) that supports strict HTTP security headers (`Content-Security-Policy` with `connect-src 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`).

For personal daily use on `sire`'s iPhone, wrap the built `dist/` output with **Capacitor** (`EN-04`) and compile an unsigned `.ipa` (`CODE_SIGNING_ALLOWED=NO`) on GitHub Actions `macos-latest` runners for free sideloading via SideStore, AltStore, or Sideloadly.

## Alternatives considered and rejected for v1

| Option | Why rejected for v1 |
|---|---|
| SwiftUI (native iOS) | Requires macOS and Xcode locally; impossible on a Linux workstation and excludes Android and laptop classmates. |
| Flutter + drift | No $0 Linux-to-iPhone test loop without cloud macOS builds and paid iOS device signing from day one. |
| React Native + Expo + EAS Build | Requires the $99/year Apple Developer Program for cloud-signed physical iPhone builds and TestFlight, restricts early beta testers to iPhone, and `expo-sqlite` on web requires WASM plus strict `COOP`/`COEP` server headers. |

## Consequences and deferred boundaries

- **Zero dollar cost across Milestones R1-R3:** No Mac hardware, no $99/year Apple Developer fee, and immediate cross-device beta access for classmates on iPhone, Android, and laptops.
- **No background PWA wake alarms in v1 (`US-15`):** Because mobile browsers kill closed Service Workers, `US-15` ships as an honest wake-time advisor and Clock handoff (with optional `.ics` / Apple Shortcuts helper) while true native OS alarms (`AlarmKit` on iOS 26+ and `AlarmManager` on Android) move to a future paid native release (`Rank 42`).
- **No native Home/Lock Screen widgets in v1 (`US-21`):** Free Apple ID sideloading strips custom App Group entitlements needed by WidgetKit, and PWAs cannot render OS widgets, so `US-21` moves to Later (`Rank 40`).
- **Storage durability mitigation (`SEC-01`, `SEC-04`):** Because regular Safari tabs purge IndexedDB after 7 days of inactivity, `SEC-04` (local JSON backup export and atomic restore) is promoted to Must-have alongside `navigator.storage.persist()` and standalone Home Screen installation guidance.
- **Future native portability preserved:** Keeping the Layer 1 Gap Finder, Layer 2 Triage/JITAI engine, Layer 3a CSP solver, and Layer 3b EMA calibrator in pure TypeScript modules allows reusing the entire core engine if a paid App Store or Google Play native build ships later.
