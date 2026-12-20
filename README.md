# Raquo

Raquo (formerly working title PulsePlan) is an offline-first student life and study triage PWA built with Vite, React, strict TypeScript, and Dexie.js (IndexedDB), plus a Capacitor wrapper for building a personal unsigned `.ipa` for iPhone sideloading.

## Project documents

- [pulseplan_v2_blueprint.md](./pulseplan_v2_blueprint.md) - Original research-backed technical and UX blueprint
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
