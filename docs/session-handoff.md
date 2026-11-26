# Next-session handoff — Tori monitoring

Updated: 2026-11-27 (Asia/Singapore).

## Testing resumed with explicit permission

The earlier **“hold these test first”** request was lifted when the user chose
**Resume harness checks** in the interactive continuation question on 2026-11-26.
Localhost was reopened and the clearer harness revision was reviewed and checked.
The next user-operated case is **minimize only**; do not infer a physical pass from
the smoke check.

The owned isolated Chrome test window was closed and its background harness finished. Personal Chrome was not closed. The harness's final output was **“Chrome closed before the final journal read.”** There is no final journal summary to interpret as another pass.

## Start here

- Work in this checkout on the existing **`monitoring`** branch. Do not switch to `main`, create a replacement branch, or touch untracked `welcome-site/.openai/`. Existing local commits include backend `84fc827`, extension/UI `6c63f77` and handoff `5f07b5e` (current HEAD). Focus observation, the manual harness and documentation updates are **uncommitted**; nothing was pushed. Verify `git status` first; preserve the existing dirty tree.
- Read `AGENTS.md`, [documentation guide](documentation-guide.md), [implementation progress](implementation-progress.md), [approved design](superpowers/specs/2026-11-18-tori-design.md), [Stage 3 plan](superpowers/plans/2026-11-19-tori-p03-monitoring.md), [monitoring protocol](monitoring-protocol.md), [pairing ADR](adr/0005-monitoring-pairing.md) and [local focus ADR](adr/0006-local-focus-observation.md). The approved design governs behavior.
- Use `npm.cmd` on Windows (PowerShell blocks `npm.ps1`). The site may be running at `http://127.0.0.1:3000`; **verify** before directing the user to it. Never read, print, request, or commit `apps/web/.env.local` or the elevated Supabase key.

## Current implementation and evidence

- P01 Task 2 remains unchecked: emailed password-recovery links open Login. P02 Tasks 1–5 are implemented; the real student exam player is **not** present.
- P03 Task 1 is **partially implemented and unchecked**: authenticated challenge issuance, redemption/contact endpoints, atomic reservation wrapper, MV3 extension (ID `micnaegjnmkjgfgfamcnbhiakoibppba`), page bridge, owl-branded popup, `/student/extension` setup page and session-scoped credentials. No student activity list or Start action is exposed.
- User confirmed the hosted pairing migration and rollback checks; installed Chrome shows the owl/popup correctly. After configuring `TORI_EXTENSION_ID` and a modern Supabase `sb_secret_` key under the existing server-only `SUPABASE_SERVICE_ROLE_KEY` name privately, the user confirmed real Chrome **Paired for readiness** and website **Last contact confirmed: paired for readiness**. This does **not** prove monitoring coverage.
- User ran `tests/db/hosted-browser-verify.sql` against browser-created readiness and reported **PASS** for SQL-role start/resume, binding, replay and ended-contact checks; it rolled back. In a bounded ten-request HTTP race after `tests/db/hosted-concurrency-seed.sql`, one start succeeded and nine returned `42501` because the wrapper revoked competing pre-issued credentials. The user's read-only hosted SQL confirmed **one attempt, one monitoring session, one bound credential**. The corrected Node probe permits those denials, but was **not rerun**. `tests/db/hosted-browser-cleanup.sql` returned **0 remaining synthetic users**. No fixture accounts remain.
- The setup page now keeps **Pair for readiness** visible; without URL context it provides labeled development-only class/activity ID fields. Safe errors distinguish missing server configuration, origin/login, invalid request, and database denial without exposing raw exceptions. The popup **Check contact** checks status; it does not initiate pairing.
- P03 Task 2 is **partially implemented and unchecked**: `focus-observer.ts` reducer, `focus-chrome.ts` adapters, active-contact attempt/session gating, private local journal, merged departures/returns, one critical event at 5,000 ms, 250 ms ambiguity handling, clock/restart uncertainty and persisted notification attempts. Readiness never collects observations. The user approved `notifications`; no broad tab/history permissions were added.
- **Verified before the latest harness UI refinement:** 144 unit tests across 24 files, workspace typecheck, lint, production webpack and extension builds, and three focused Chrome tests passed. Installed-Chrome synthetic active-contact checks cover tab critical/return, refresh, forced worker termination/wake, trusted local/session isolation and browser-exit queue persistence/capability loss. These are historical results, not verification of the current untested harness UI. No new hosted SQL was run. See [progress](implementation-progress.md).
- [`tests/manual/focus-chrome.mjs`](../tests/manual/focus-chrome.mjs), [instructions](manual-focus-check.md): its earlier `--smoke` revision passed **natural idle termination/wake** with the worker explicitly `attached: false`. The first Playwright-based attempt attached to the worker and timed out; it is not suspension proof. The working approach uses direct pipe CDP and a loopback response-only fixture proxy that never forwards HTTP/HTTPS tunnels. It needs no dev server, real account, hosted fixture or environment file. Attach only the test document, not the extension worker; send `Extensions.getStorageItems` through the document session to supply its browser context.
- The raw-driver harness increment also passed syntax/lint and reran 144 unit tests, but did not repeat production/extension builds. Its latest plain-language/frozen-result refinement below has **not** been syntax/lint/smoke checked.

## User-confirmed physical results

1. **Other-app focus: Works.** The user confirmed the short (~2-second) and long (~6-second) Alt+Tab case.
2. **Minimize: inconclusive**, not passed or failed — “i cant confirm it clearly.”
3. **Sleep/wake: inconclusive**, not passed or failed — “im not sure about the outcome.”
4. **Notifications: Not checked.** No confirmed visible/suppressed alert or actual Chrome permission-denied outcome.

Headless natural-idle mechanics are agent-verified as described above; the user did not separately confirm headed idle suspension. Do not infer physical passes from synthetic logs. API `accepted` does not mean the warning was seen, and OS suppression does not prove Chrome returned permission `denied`.

**Latest minimize follow-up:** the user retried in the isolated Chrome window and
reported zero departure/critical/return records. A headed native-window check
reproduced it while Chrome confirmed the minimized state. Added
`chrome.windows.onBoundsChanged` sampling to the adapter (no new permission).
The rebuilt extension now passes the test-only **Run six-second minimize** control
and `--minimize-check`: exactly one departure/critical/return, ~6.02 seconds,
no unknown intervals, duplicates or dropped records. The user subsequently selected
**Works** for this rebuilt harness-driven native minimize/restore case and its
frozen counts. Keep the earlier zero-record failure in the evidence history;
sleep/wake and notification visibility remain unconfirmed. Latest checks:
**145 unit tests**, typechecks, lint, extension build, three
focused Chrome tests, Node syntax and natural-idle/freeze smoke. Web production
build was not rerun because web source did not change.

**Latest sleep/wake follow-up:** the user reported the frozen isolated-test summary
as **0 departures / 0 critical / 0 returns / 1 unknown interval**, with unknown
duration not measured, no duplicate criticals and zero dropped records. This is
consistent with not inventing continuous coverage through sleep. Notification
visibility/denial and the remaining Stage 3 gates are still unverified.

**Latest notification follow-up:** the user confirmed seeing the “Return to your
Tori exam” notification during the isolated synthetic minimize case. The API
outcome, OS suppression and actual Chrome permission denial were not user-confirmed;
do not infer them from visibility. Task 2 remains unchecked.

**Suppression exercise follow-up:** after instructions to disable Chrome
notifications in Windows, the user reported no visible warning, but an **accepted**
API outcome; events still recorded one departure/critical/return over 12.7 seconds,
with zero unknowns, duplicates or dropped records. This does not prove Chrome
returned permission `denied`. The user confirmed restoring their original Windows
notification setting.

## Latest harness refinement — checks passed, physical confirmation pending

The user could not clearly interpret the raw JSON, so a **test-only** refinement
in `tests/manual/focus-chrome.mjs` now provides:

- Plain-language totals: departures, critical events, returns, unknown intervals, latest duration, duplicate critical events, dropped records and warning API outcome.
- Collapsed technical records instead of presenting raw JSON as the main result.
- **Stop and show result**: intended to sample the visible target, reject subsequent synthetic contact to remove only the fake capability, retain the journal and freeze the displayed result. Returning to OpenCode should then stop adding departures to the case.
- Updated smoke assertions for the freeze control/totals and journal stability after leaving the frozen target. **The revised smoke check passed** on resumption, along with syntax, lint, extension build and all 144 unit tests. The first unit rerun exposed a fake-clock reset in the restart test; it was corrected by capturing the intended wake timestamp before clearing timers, without changing production retention.
- Added a test-only six-second native minimize/restore control with frozen results
  and confirmed window states. Its headed `--minimize-check` passes after the
  adapter's bounds-event fix. The proxy handles reset sockets without forwarding
  real traffic.

The [manual guide](manual-focus-check.md) now uses the freeze control. Retry
minimize with this clearer page before sleep/notification checks. Do not treat
“1 departure / 1 critical / 1 return” as a cheating or automatic pass verdict.

## Changed-file map

- Runtime: `apps/extension/src/background/focus-observer.ts` (new reducer), `focus-chrome.ts` (new adapters), and existing `index.ts` / `pairing.ts` integration.
- Contracts/config: `packages/contracts/src/monitoring.ts`, its `index.ts` exports, extension `manifest.json`, `popup.html` and `scripts/build-extension.mjs`. Only `notifications` was added as a permission; the public ID did not change.
- Tests: new `tests/unit/focus-observer.test.ts`, `tests/unit/focus-chrome.test.ts`; updates to `tests/unit/extension-pairing.test.ts` and `tests/e2e/extension-pairing.spec.ts`; new `tests/manual/focus-chrome.mjs`.
- Docs: progress/protocol/architecture/development/API/privacy summaries, `AGENTS.md`, `README.md`, pairing ADR follow-up, new [ADR 0006](adr/0006-local-focus-observation.md), new [manual guide](manual-focus-check.md), and this handoff.

New files are currently **untracked**; `git diff` alone will not show their contents. Inspect them explicitly before any future commit. No new migration, dependency, exam player, event ingestion or production Start action was added.

## Proposed continuation — only when requested

1. Harness syntax/lint/smoke and 144 unit checks passed after the user lifted the hold. Retry **minimize only** with the clearer frozen result. Use a short interactive Works/Fails/Not checked question and allow comments, rather than asking the user to interpret a JSON dump. Continue sleep/wake, headed idle and notification checks separately. Keep Task 2 unchecked until required evidence exists.
2. Build P03 Task 3 delivery/recovery next: authenticated bound event ingestion, deduplication, persistent queue/ack, >30-second unknown-coverage gaps and late recovery. Keep observed events distinct from missing coverage.
3. Only after readiness, observation and delivery are integrated, expose the guarded built-in exam player and atomic Start/resume (Task 4); then completed teacher reports (Task 5). Keep no monitoring bypass or student Start/list action meanwhile.
4. Revisit Task 1's remaining real-Chrome hosted negatives (wrong identity/activity/origin/version, replay/expiry) and browser exam-start flow when the player exists. The existing synthetic accounts were deleted; create a fresh bounded fixture for further hosted tests. Do not mark Task 1 complete on the SQL-role test alone. Measure 30-student load separately before any capacity claim.

## Constraints and housekeeping

- Chrome uses `storage`, user-approved `notifications` and exact `http://127.0.0.1:3000/*` host permission. Capability/active binding remains in trusted session storage; the bounded credential-free journal is in trusted local storage. Only the server-only redemption/contact client may use the elevated key. Do not put credentials in the extension, `NEXT_PUBLIC_*`, fixtures, screenshots or chat. Preserve the stable public extension ID.
- Hosted Supabase SQL Editor is the approved path; Docker is not required. Do not reapply migration `202611190007` or rerun committed fixtures without checking state. Test safety guards remain intact.
- Keep phase plan checkboxes evidence-based; partial evidence belongs in `docs/implementation-progress.md`. When requesting manual tests, provide a short interactive Works/Fails/Not checked checklist and record only confirmed results.
- No commits or pushes were made for this session's increment. If asked to commit, stay on `monitoring`, review/include the intended new files, keep the unverified refinement labeled honestly, and exclude `welcome-site/.openai/`. Do not push unless requested.
