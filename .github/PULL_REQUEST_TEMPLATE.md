## Linked issues
<!-- Intermediate task: Closes #<sub-issue> and Refs #<story-issue> -->
<!-- Final task of story: Closes #<sub-issue> and Closes #<story-issue> -->
Closes #
Refs #

## Summary
- What changed:
- Why:

## Verification
- [ ] Local Linux checks passed (`lint`, `typecheck`, Vitest, `npm run build`)
- [ ] Verified in mobile Safari (iPhone PWA) and Chromium (plus sideloaded `.ipa` if R2+)

## Solo self-review checklist
- [ ] Diff is small (< 300 LOC) and read line-by-line in GitHub Files Changed
- [ ] Zero PII (task titles, courses, reflections) logged (`SEC-02`) and zero outbound requests after asset caching (`NFR-07`)
- [ ] Zero `dangerouslySetInnerHTML` / unsafe HTML sinks and zero external font/tracker URLs
- [ ] Zero red overdue states, streaks, or loss-framed task copy (`NFR-10`)
- [ ] If Dexie/IndexedDB schema changed, upgrade migration and pre-upgrade backup recovery were tested (`NFR-08`)
- [ ] If a new dependency, parser, or browser permission was added, `npm audit` and `EN-05` threat model were updated
