# Privacy and zero-network verification

This checklist verifies `SEC-02` and `NFR-07` before any Milestone R1, R2, or R3 release. All scheduling, storage, and diagnostic checks run locally on the student's device with zero outbound traffic after initial static asset caching.

## Automated build check

Run the full production build and bundle audit from the repository root:

```bash
npm run build && npm run verify:privacy
```

The `verify:privacy` script scans `dist/` and fails the build if it finds missing PWA artifacts (`index.html`, `manifest.webmanifest`, `sw.js`), any `.map` source map, any external or protocol-relative URL inside HTML, CSS, or manifest files, or any banned font CDN, ad, or analytics domain inside bundled JavaScript. GitHub Actions runs this same command inside the `build-pwa` job on every pull request.

## Ten-minute DevTools network check

Use this manual check on a fresh production build to verify `SEC-02` Scenario 1 in Chromium and Safari:

1. Build and serve the production bundle locally with `npm run build && npm run preview`.
2. Open the preview URL in Chromium (or Safari Web Inspector on iPhone/macOS) and open the Network panel.
3. Enable `Preserve log` and wait until the initial static assets (`index.html`, CSS, JS, icons, `manifest.webmanifest`, and `sw.js`) finish loading and the Service Worker activates.
4. Clear the recorded Network entries.
5. Use Raquo continuously for 10 minutes across normal workflows (adding and editing fixed blocks, toggling active states, creating tasks, running a focus timer, and opening Nightly Reset). Repeat a short pass with Network throttling set to `Offline` so cached Service Worker responses are verified directly.
6. Confirm the Network panel shows `0` outbound HTTP or HTTPS requests after step 4.

## Unhandled error check

While DevTools is open during the session above, inspect the Console panel. ESLint blocks raw `console` calls and outbound APIs (`fetch`, `XMLHttpRequest`, `WebSocket`, `navigator.sendBeacon`) across `src/`. Global runtime error handlers route unhandled failures through `src/privacy/safeLogger.ts`, which keeps only the UTC timestamp, error code, safe `Error.name`, and query-stripped stack frames. Confirm that no task titles, `first_tiny_step` text, course names, block titles, or reflection notes appear in Console output.
