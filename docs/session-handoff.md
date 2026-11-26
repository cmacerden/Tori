# Next-session handoff — Tori monitoring

Updated: 2026-11-27 (Asia/Singapore).

## Start here

- **Localhost is running** at `http://127.0.0.1:3000` (login returned HTTP 200 on
  2026-11-27). The user explicitly said **do not close it**. Verify with an HTTP
  request before directing the user to it, and leave the dev-server process alone.
- Work in this checkout on **`monitoring`**, currently clean and synced with
  `origin/monitoring` at `bacb186`. All four local commits are pushed (`84fc827`
  backend, `6c63f77` extension/UI, `5f07b5e` docs/handoff, `bacb186` focus
  observation). Do not switch to `main` or create a new branch. The untracked
  `welcome-site/.openai/` directory is unrelated and must stay untouched.
- Use `npm.cmd` on Windows (PowerShell blocks `npm.ps1`). Never read, print,
  request or commit `apps/web/.env.local` or the elevated Supabase key.
- Read `AGENTS.md`, [documentation guide](documentation-guide.md),
  [implementation progress](implementation-progress.md),
  [approved design](superpowers/specs/2026-11-18-tori-design.md),
  [Stage 3 plan](superpowers/plans/2026-11-19-tori-p03-monitoring.md),
  [monitoring protocol](monitoring-protocol.md),
  [ADR 0005](adr/0005-monitoring-pairing.md) and
  [ADR 0006](adr/0006-local-focus-observation.md). The approved design governs
  behavior; keep Task 1 and Task 2 checkboxes unchecked.

## Implemented state

- P01 Task 2 stays unchecked (recovery link opens Login). P02 Tasks 1–5 are
  implemented; there is **no real student exam player**.
- P03 Task 1 partial: pairing/contact endpoints, atomic reservation wrapper, MV3
  extension (public ID `micnaegjnmkjgfgfamcnbhiakoibppba`), page bridge, owl popup,
  `/student/extension` setup page and session-scoped credentials. No student
  activity list or Start action is exposed. Setup keeps **Pair for readiness**
  visible and offers development-only class/activity ID fields without URL context.
- P03 Task 2 partial: `focus-observer.ts` reducer and `focus-chrome.ts` adapters with
  active-contact-only gating, a bounded credential-free local journal, merged
  departures/returns, one critical at 5,000 ms, 250 ms ambiguity handling, clock/
  restart uncertainty, and persisted notification attempts. A Windows minimize
  fix added `chrome.windows.onBoundsChanged` sampling without new permissions.
  `notifications` is the only added permission; no broad tab/history access.
- No event ingestion, delivery queue, server gap classification, renewal, player,
  reports or production Start bypass exists.

## Evidence

- Hosted pairing: user confirmed real Chrome **Paired for readiness** after
  privately configuring `TORI_EXTENSION_ID` and a modern `sb_secret_` key under
  `SUPABASE_SERVICE_ROLE_KEY`. `tests/db/hosted-browser-verify.sql` reported **PASS**
  (SQL-role start/resume/binding/replay/ended-contact, rolled back). A ten-request
  race gave one attempt/session/credential and nine credential revocations;
  cleanup returned **0 remaining synthetic users**. No fixture accounts remain.
- Focus checks: **145 unit tests**, workspace typechecks, lint, extension build,
  three focused Chrome tests, headless natural-idle/freeze smoke and headed
  `--minimize-check` passed after the bounds fix. Installed-Chrome synthetic tests
  also cover tab critical/return, refresh, forced worker stop/wake, trusted storage
  isolation and browser-exit queue persistence. Production web build was not rerun
  after the focus-only changes.
- User-reported physical/synthetic results ([harness](tests/manual/focus-chrome.mjs),
  [guide](manual-focus-check.md)):
  1. **Other-app focus: Works** (short and long Alt+Tab).
  2. **Minimize: Works** after the bounds fix, via **Run six-second minimize**:
     1 departure / 1 critical / 1 return, ~6 s, no unknown intervals, duplicates or
     dropped records. The earlier zero-record attempt is retained as a failed case.
  3. **Sleep/wake:** 0 departures / 0 critical / 0 returns / **1 unknown interval**
     with unmeasured duration; consistent with no invented coverage, not a full pass.
  4. **Notification visibility: Works** — user saw “Return to your Tori exam”.
  5. **OS suppression:** no warning visible while Chrome reported **accepted** API
     result and events still recorded. Original Windows notification setting was
     restored. This is *not* proof Chrome returned permission `denied`.

## Next steps

1. Ask the user before testing again; use short interactive Works/Fails/Not checked
   questions and record only confirmed results. The remaining Task 2 check is
   real-Chrome notification **permission denied** (unit test exists, browser case
   does not); keep Task 2 unchecked until required evidence exists.
2. Build P03 Task 3 delivery/recovery next: authenticated bound event ingestion,
   deduplication, persistent queue/ack, strictly-over-30-second transport gaps and
   late recovery. Keep observed local events distinct from unknown coverage.
3. Only after readiness, observation and delivery integrate, expose the guarded
   built-in exam player and atomic Start/resume (Task 4); then teacher reports
   (Task 5). No monitoring bypass or student Start/list action meanwhile.
4. Revisit Task 1's real-Chrome hosted negatives and browser exam-start flow when
   the player exists; recreate a bounded synthetic fixture. Measure the 30-student
   target separately before any capacity claim.

## Constraints

- Chrome uses `storage`, user-approved `notifications` and exact
  `http://127.0.0.1:3000/*` host permission. Capabilities stay in trusted session
  storage; the bounded credential-free journal is in trusted local storage. Only
  the server-only redemption/contact client may use the elevated key. Keep the
  stable public extension ID.
- Hosted Supabase SQL Editor is the approved path; Docker is not required. Do not
  reapply migration `202611190007` or rerun committed fixtures without checking
  state. Keep local test safety guards and the original welcome preview intact.
- Update authoritative docs in the same change as behavior; keep evidence in
  [implementation progress](implementation-progress.md), not plan checkboxes.
- Everything intended is committed and pushed. Exclude `welcome-site/.openai/`
  from any future commit; do not push unless asked.
