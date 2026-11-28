# Next-session handoff — Tori monitoring

Updated: 2026-11-28 (Asia/Singapore).

## Start here

- **Localhost is running** at `http://127.0.0.1:3000` (login returned HTTP 200 on
  2026-11-27). The user explicitly said **do not close it**. Verify with an HTTP
  request before directing the user to it, and leave the dev-server process alone.
- Work in this checkout on **`monitoring`**. `origin/monitoring` was last known
  at `bacb186`; `0dce1dc` updated the handoff locally and Task 3 server work is
  uncommitted. Recheck status before continuing. Do not switch branches or touch
  the unrelated untracked `welcome-site/.openai/` directory.
- Use `npm.cmd` on Windows (PowerShell blocks `npm.ps1`). Never read, print,
  request or commit `apps/web/.env.local` or the elevated Supabase key.
- Read `AGENTS.md`, [documentation guide](documentation-guide.md),
  [implementation progress](implementation-progress.md),
  [approved design](superpowers/specs/2026-11-18-tori-design.md),
  [Stage 3 plan](superpowers/plans/2026-11-19-tori-p03-monitoring.md),
  [monitoring protocol](monitoring-protocol.md),
  [ADR 0005](adr/0005-monitoring-pairing.md) and
  [ADR 0006](adr/0006-local-focus-observation.md) and
  [ADR 0007](adr/0007-active-monitoring-ingestion.md). The approved design governs
  behavior; keep Tasks 1–3 unchecked.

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
- P03 Task 3 partial: the active `/api/monitoring/events` endpoint and migration
  `202611190008_monitoring_events.sql` add scoped ingestion, deduplication and
  closed transport gaps. Chrome now uploads bounded batches, applies exact acks,
  and retries without blocking focus/logout writes. Scoped overflow notices
  report evictions before local acknowledgement, not confirmed server loss.
  Renewal uses the same bearer and extends only its expiry through active contact.
  Migration `202611190010_monitoring_recovery.sql` plus `/api/monitoring/recovery`
  add a separate hashed after-end grant for the same verified student/attempt
  within 24 hours; recovery marks `received_after_end` and cannot move contact or
  change submission, answers, deadlines or grades. The user confirmed hosted
  migrations 008–010 and the complete monitoring rollback fixture passed;
  integrated hosted Chrome delivery remains pending.
  No player, reports or production Start bypass exists.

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
   isolation and browser-exit queue persistence. Current Task 3 build evidence
   follows below.
- User-reported physical/synthetic results ([harness](../tests/manual/focus-chrome.mjs),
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
- Task 3's 175 unit tests, workspace checks, both builds and four focused Chrome
  checks passed. Chrome recovery used scoped notices generated by the reducer;
  focus timing with a full browser journal remains unverified. Ingestion
  (including overflow), pairing, reservation and finalization rollback fixtures
  passed in disposable PostgreSQL with no synthetic users left. No hosted
  migration was applied. User re-confirmed readiness pairing and cleanup at zero.
- Renewal follow-up: 180 unit tests, both builds, four focused Chrome checks and
  the four disposable PostgreSQL fixtures passed. Synthetic Chrome uploaded
  after the original expiry. Hosted migrations subsequently passed as noted above.
- Recovery increment: 185 unit tests, workspace typecheck, lint, SQL statement
  parsing, both builds, five focused Chrome checks and disposable PGlite
  rollback fixtures passed. The after-end Chrome test uses a synthetic grant
  through the setup-page bridge. Hosted recovery registration and upload
  through the actual setup button remain pending.

## Next steps

1. Ask the user before testing again; use short interactive Works/Fails/Not checked
   questions and record only confirmed results. The remaining Task 2 check is
   real-Chrome notification **permission denied** (unit test exists, browser case
   does not); keep Task 2 unchecked until required evidence exists.
2. Continue P03 Task 3 with integrated hosted Chrome ingestion and recovery.
   The user already applied migrations `202611190008`–`202611190010` and
   confirmed the complete hosted ingestion rollback fixture passed. Do not
   reapply them. Preserve upload/ack/heartbeat, scoped overflow and recovery;
   keep local observations distinct from unknown coverage.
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
- Exclude `welcome-site/.openai/` from any future commit; do not push unless asked.
