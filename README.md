# Raquo

Raquo is an offline-first student life and study triage PWA built with Vite, React, strict TypeScript, and Dexie.js (IndexedDB), plus a Capacitor wrapper for building a personal unsigned `.ipa` for iPhone sideloading.

## Project documents

- [raquo_v2_blueprint.md](./raquo_v2_blueprint.md) - Research-backed technical and UX blueprint
- [product_backlog.md](./product_backlog.md) - Ordered solo product backlog (48 ranked items across Milestones R1-R3)
- [WORKING_AGREEMENT.md](./WORKING_AGREEMENT.md) - Solo Continuous Kanban and GitHub PR workflow
- [docs/ADR-001-stack.md](./docs/ADR-001-stack.md) - Stack decision record (Vite + React + TS + Dexie PWA + Capacitor unsigned `.ipa`)
- [docs/THREAT_MODEL.md](./docs/THREAT_MODEL.md) - STRIDE-lite threat model and PR security review trigger rule
- [docs/DATA_INVENTORY.md](./docs/DATA_INVENTORY.md) - 9-table IndexedDB data inventory and RA 10173 mapping

## Local development

Install dependencies and run checks on Linux:

```bash
npm install
npm run lint
npm run typecheck
npm test
npm run build
```

Run the development server or preview the offline PWA build over your local Wi-Fi network for iPhone testing:

```bash
npm run dev -- --host
npm run preview -- --host
```

## Static HTTPS hosting and security headers

Production HTTPS security headers (`Content-Security-Policy` with `connect-src 'none'` on app routes and `connect-src 'self'` on `/sw.js`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `Strict-Transport-Security`, and `X-Frame-Options: DENY`) are configured in `public/_headers` (Cloudflare Pages) and `vercel.json` (Vercel), mirrored locally by `npm run preview`, and verified in CI via `npm run verify:privacy` (see [docs/PRIVACY_VERIFICATION.md](./docs/PRIVACY_VERIFICATION.md)).

## Personal unsigned iOS `.ipa` (`EN-04`)

Raquo wraps the built `dist/` bundle with Capacitor (`capacitor.config.ts` and `ios/`) and compiles an unsigned `.ipa` on GitHub Actions `macos-latest` (`CODE_SIGNING_ALLOWED=NO`, zero Apple credentials in Git) via [`.github/workflows/build-ios-ipa.yml`](./.github/workflows/build-ios-ipa.yml).

1. Open the repository **Actions** tab on GitHub and select **Build Unsigned iOS IPA** (runs automatically on app pushes to `main`, or click **Run workflow** anytime).
2. Download the **`Raquo-unsigned-ipa`** artifact and unzip `Raquo-unsigned.ipa`.
3. Sideload `Raquo-unsigned.ipa` onto your iPhone using SideStore, AltStore, or Sideloadly (free Apple IDs require a 7-day refresh).

To resync local `dist/` assets into `ios/` on Linux, run `npm run cap:sync`.
