# Next-session handoff — Tori monitoring

Updated: 2026-11-30 (Asia/Singapore).

## Start here

- **Player entry enabled 2026-11-30 for a testing deployment (user-directed).**
  `studentPlayerEnabled = true` in
  `apps/web/src/server/attempts/player-gate.ts`. This was an explicit user
  decision to deploy today for testing requirements, not evidence that Tasks 1–4
  are complete: authenticated Chrome start/negative checks and monitoring
  overflow/renewal remain unverified. The gate test was updated and all checks
  rerun. Do not flip it back without user direction.

- **Offline action fix/retest passed; the gate was closed before the testing
  enablement below.** Player
  actions now authorize inside their existing error boundaries; 211 unit tests,
  typechecks and lint passed. Fresh copied quiz
  `84e139fe-c4a1-443c-9f07-06b0ac6709b4`, attempt
  `69e4aec1-a782-49c5-bcc2-75ff056d9acd`, retained the offline False draft through
  expiry while the submitted server answer remained True. The recovered-draft
  action succeeded and cleared the local backup after acknowledgement. No Login
  redirect occurred on this retry. Blank retake 2 was finalized/released at 0/6;
  student still sees 6/6. User-run SQL readback passed: timed_out, submitted/saved
  True, exactly one separate False draft, zero active test attempts. Monitoring
  counts were five stored / zero received_after_end; after-end monitoring delivery
  and local drain for this retry are not verified. User approved preparation of
  `tests/db/hosted-player-cleanup.sql`; disposable success/four negative checks
  passed. User subsequently confirmed **SQL Passed; Forget pairing Done**.
  The scoped synthetic fixture was cleaned up with accounts/profiles preserved;
  no independent agent hosted count or Chrome storage check followed.
  Commit `8842b2e` was then pushed to `origin/monitoring` with the user's explicit
  approval for the testing deployment. Tasks 1–4 remain unchecked.

- **Synthetic browser fixture cleaned up (user-confirmed).** Core six-type
  journey, refresh/resume, blank retake/highest score and untimed stop passed.
  The earlier offline Login redirect is historical; its narrow player-action
  fix and fresh retry passed as described above. No unsaved edit or draft loss
  was demonstrated in the failed first run. Synthetic class:
  `335930ae-abfa-45e6-94eb-76125265a4c1`; published six-type quiz:
  `be0bbe0b-fe60-4767-8476-83d01bdf6f55`. Teacher created/published through the UI;
  the synthetic student joined through the class-code form. These IDs are now
  historical; do not reuse them as live fixtures. Do not store the code.

- **Hosted player migration applied (user-confirmed, 2026-11-30).** The read-only
  preflight matched expected results and the user reported the complete
  `202611290001_quiz_player.sql` migration passed, followed by a pass for the whole
  rollback-only `tests/db/quiz-player.sql` and all five compatibility fixtures:
  pairing, attempt-start, answer-finalization, monitoring-ingest and grading-release.
  Do not reapply the migration. Controlled authenticated teacher/student tests
  subsequently passed the cases noted above; aggregate answer readback passed.
  Remaining monitoring negatives are pending; fixture cleanup was user-confirmed.
  The gate is closed.

- **Latest work: Stage 3 Task 4 built behind a closed gate.** Read
  [exam-player contract](exam-player.md) and the latest Task 4 progress section.
  Source routes/actions/controls and a new migration exist, but
  `studentPlayerEnabled = false` in `apps/web/src/server/attempts/player-gate.ts`.
  No real Student Start/list action is enabled. Migration
  `202611290001_quiz_player.sql` is **applied** on hosted development with
  user-confirmed rollback/compatibility passes; do not reapply it, enable entry,
  commit or push automatically. Task 4 stays unchecked
  pending hosted/integrated checks. These latest notes supersede older statements
  below that the player has no source implementation.

- **Localhost is running by renewed user request (2026-11-30).** Restarted with
  `npm.cmd run dev --workspace @tori/web`; `/login` returned HTTP 200.
- **User runs hosted SQL; agent drives authenticated localhost Chrome.**
  Supabase dashboard sign-in initially blocked the agent. The user subsequently
  applied/verified SQL themselves; do not assume the agent's dashboard tab is
  authenticated. The user ran `tests/db/hosted-player-readback.sql` whole and
  supplied its PASS plus five stored / zero after-end monitoring counts.
  Recovery queued in Chrome is not delivery proof; do not claim after-end
  monitoring recovery passed for this retry. User approved preparing guarded
  cleanup SQL and confirmed it passed, followed by Chrome Forget pairing.
  Do not rerun `tests/db/hosted-player-cleanup.sql` against the removed fixture.
  Never substitute the older account-deleting `hosted-browser-cleanup.sql`.
  Next review remaining authenticated monitoring negatives/overflow gates;
  do not repeat the completed core journey or enable the player automatically.
- **Notification denial browser case passed (2026-11-30, agent-run).** The user
  approved `--notification-denied-check` in the manual harness after reporting
  Chrome's site control locked at “Allowed by extension.” A fresh disposable
  profile's notifier preference made real Chrome return `denied`; one departure,
  critical and return persisted without unknown intervals, duplicates or drops.
  No API mock, worker debugger, manifest change or personal/Windows setting edit.
  This is controlled-profile browser evidence, not a manually denied prompt or
  hosted exam. Task 2 remains unchecked; see the latest progress section.
- Work in this checkout on **`monitoring`**. Existing commits were pushed by user
  request; `origin/monitoring` and local `HEAD` were confirmed at `731026a`.
  Task 4 source, tests, migration and documentation changes remain uncommitted.
  Recheck status before continuing. Uncommitted and unrelated: `apps/web/src/app/login/page.tsx`,
  untracked `setup-preview/` and `welcome-site/.openai/`. Do not switch branches,
  commit those, or push unless asked.
- Uncommitted new test scripts from the failed hosted recovery attempt:
  `tests/db/hosted-recovery-fixture.sql`, `hosted-recovery-start.sql` and
  `hosted-recovery-end.sql`. They **commit** data when run and are not part of a
  fixture suite; read them before reusing.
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
  implemented. P03 Task 4 source now exists but is **closed**:
  `studentPlayerEnabled = false` in
  `apps/web/src/server/attempts/player-gate.ts` refuses the activity player route,
  the attempt-receipt redirect, the class list and every player Server Action. No
  URL or environment variable opens it. Treat it as not shipped until the gates
  below pass.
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
  integrated hosted Chrome delivery remains pending. A first hosted recovery
  attempt did **not** pass: the recovery button reported no queued events and
  the server held 19 observations, all received during the active session.
  No production Start bypass exists; the Task 4 player source is gated shut.
  Reports are pending.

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
- Task 4 gated player (agent-run, 2026-11-29): **208 unit tests passed across 28
  files**; workspace typecheck, lint (zero errors, one existing unrelated
  `setup-preview/app.js` warning), SQL statement parsing, extension build and an
  isolated production webpack build passed. Disposable PGlite PostgreSQL passed
  the quiz-player, pairing, attempt-start, answer-finalization, monitoring-ingest
  and grading-release rollback fixtures. Two installed-Chrome synthetic-service
  player checks passed (six controls/save/refresh/resume/submit; offline failure,
  server expiry and separate draft recovery) plus the installed-Chrome pairing
  check; three authenticated builder cases skipped for missing test identities.
  None of this is hosted evidence. See
  [exam-player](exam-player.md) and
  [implementation progress](implementation-progress.md).
- Hosted recovery attempt (user-reported, 2026-11-28) — **not a pass**:
  1. User applied migrations `008`–`010` and the complete
     `tests/db/monitoring-ingest.sql` rollback fixture returned PASS.
  2. Confirmed accounts `p03-hosted-teacher@example.com` /
     `p03-hosted-student@example.com`; the student already had a `student`
     profile, so a **new** fixture (`hosted-recovery-fixture.sql`) was used
     instead of the old `hosted-browser-fixture.sql`, which would conflict.
     It preserved the existing profile and returned PASS.
  3. Chrome pairing on the synthetic activity returned **Paired for readiness**.
  4. `hosted-recovery-start.sql` returned PASS (one committed attempt) within
     the readiness/contact window.
  5. Offline departure then reconnect was performed with the extension
     **disabled**, intending to force a queued record.
  6. `hosted-recovery-end.sql` **failed** its guard: the attempt had already
     **timed out** (deadline 01:48:26Z, ended 01:49:00Z). Nothing was submitted
     by the script; the server deadline ended monitoring.
  7. After re-enabling the extension, **Recover queued events** reported
     "No queued events for this account in this Chrome profile."
  8. Hosted counts: **19 stored observations, 0 `received_after_end`**.
  Conclusion: the offline record never became a recoverable queued event, or
  it was uploaded before the end. Recovery upload/registration through the real
  button is still unverified. Cause not yet diagnosed; the fixture class/quiz
  and ended attempt remain committed.

## Next steps

**Latest controlled recovery result (2026-11-29): PASS for the user-run hosted
happy path.** The later `a043` fixture's start/contact and immediate journal
creation were confirmed, followed by offline buffering, guarded submission and
the real setup-page Recover queued events control. Server counts rose from
four total / zero after-end to **13 total / nine after-end** and remained stable.
Submission state (`submitted`), deadline, monitoring end and last contact stayed
unchanged. The final local summary showed zero eligible queued events, zero
post-end events and no recovery grant. The five-event offline snapshot was not
a final pre-disable count; the additional four recovered records were not
individually inspected. See implementation progress for exact timestamps and
user-reported evidence.

The old failed `a041` attempt is historical. A subsequent `a042` attempt also
timed out without stored observations; its journal was absent when inspected,
with cause unresolved. Do not rerun or mutate either ended attempt. Synthetic
classes/activities/attempts for all three prefixes (`a041`, `a042`, `a043`) were
subsequently cleaned up: the user confirmed zero remaining classes, activities
and attempts after the guarded class-scoped transaction. It preserves auth
accounts/profiles and uses existing cascades; dependent counts and account/profile
preservation were not independently queried. Chrome Forget pairing was requested
but not separately confirmed.
The remaining retry instructions in item 2 below are superseded by the successful
controlled test; do not create another recovery fixture just to repeat it.
Next prioritize the remaining Chrome gates. Tasks 1–3 stay
unchecked; the player remains gated. The three existing commits were pushed to
`origin/monitoring` at `731026a`; subsequent documentation edits remain local.

1. Ask the user before further interactive checks; use short Works/Fails/Not checked
   questions and record only confirmed results. Actual notification denial now has
   agent-run installed-Chrome evidence as noted above. Review remaining physical/
   sleep evidence and integrated monitoring gates; Task 2 stays unchecked.
2. Continue P03 Task 3 with integrated hosted Chrome recovery. Migrations
   `202611190008`–`202611190010` are already applied — do not reapply them.
   Preserve upload/ack/heartbeat, scoped overflow and recovery; keep local
   observations distinct from unknown coverage.
   - Leading hypothesis for the failed attempt: the 20-minute fixture quiz ran
     close to its deadline, so the offline departure was observed at or after
     the effective end and was correctly filtered out (`observedAt <=
     least(ended_at, deadline_at)`). Unverified.
   - Next try: reuse the committed class/quiz but give the attempt a long
     duration (e.g. 60 minutes), and do the offline departure **immediately**
     after the start script passes. Before ending, confirm the queued record
     exists — read the extension's local `observer` storage in the test profile
     (Chrome DevTools on the extension service worker) and check that a
     post-contact record is present. Only then disable the extension, reconnect,
     end the attempt, and click **Recover queued events**.
   - Verify the hosted result with a read-only aggregate over
     `private.monitoring_observations` counting `received_after_end = true`, and
     confirm `monitoring_sessions.last_contact_at` did not move.
   - Then clean up the synthetic fixture rows/accounts explicitly; the old
     `tests/db/hosted-browser-cleanup.sql` targets the old fixture IDs and the
     old `p03-hosted-student` profile assumption, so check it before running.
3. Task 4 (built-in player) is implemented but closed. Do **not** enable
   `studentPlayerEnabled` or expose Start/list. Next verification, only after user
   approval:
    - Hosted migration `202611290001_quiz_player.sql`, whole quiz-player rollback
      fixture and five compatibility fixtures passed (user-confirmed, 2026-11-30).
      Do not reapply it or repeat those checks merely because older notes say pending.
   - Run the authenticated journey: teacher creates/publishes a quiz, student
     starts from the canonical activity page in the same tab with the extension
     paired, answers all six types, autosaves, resumes, submits, teacher reviews
     and releases, student sees the released grade. Then retake/highest-score,
     untimed stop, blank submit, deadline rejection and reconnect-resume cases.
   - Flip the gate only in a separate change after those pass; then Task 4 may be
     checked. Reports (Task 5) follow.
4. Revisit Task 1's real-Chrome hosted negatives and browser exam-start flow when
   the player is enabled; recreate a bounded synthetic fixture. Measure the
   30-student target separately before any capacity claim.

## Constraints

- Chrome uses `storage`, user-approved `notifications` and exact
  `http://127.0.0.1:3000/*` host permission. Capabilities stay in trusted session
  storage; the bounded credential-free journal is in trusted local storage. Only
  the server-only redemption/contact client may use the elevated key. Keep the
  stable public extension ID.
- Hosted Supabase SQL Editor is the approved path; Docker is not required. Do not
  reapply migration `202611190007` or rerun committed fixtures without checking
  state. `hosted-recovery-fixture.sql` refuses occupied fixture IDs and preserves
  an existing student profile, but it **commits**; `hosted-recovery-start.sql`
  commits one attempt and `hosted-recovery-end.sql` commits a submission. Keep
  local test safety guards and the original welcome preview intact.
- Migration `202611290001_quiz_player.sql` is **applied** on hosted development;
  the user confirmed player and compatibility rollback checks passed. Do not
  reapply it, enable the player gate, commit or push automatically.
- Update authoritative docs in the same change as behavior; keep evidence in
  [implementation progress](implementation-progress.md), not plan checkboxes.
- Exclude `welcome-site/.openai/` from any future commit; do not push unless asked.
