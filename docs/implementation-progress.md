# Implementation progress

Updated: 2026-11-28. Active checkout: original Tori folder, branch monitoring.

| Stage | Status |
| --- | --- |
| 1. Foundation | Tasks 1, 3 and 4 checked. Task 2 remains open: password recovery fails after email delivery. |
| 2. Built-in exams | Tasks 1–5 checked. Authoring, guarded attempt services, finalization and teacher/student grading verified. No real student exam start/player until Stage 3. |
| 3. Chrome monitoring | Tasks 1–3 partial. Hosted readiness/start checks and ingestion/transport gaps/overflow/renewal/recovery rollback fixture confirmed. Chrome delivery passed against a synthetic server; integrated hosted delivery/recovery and the player remain pending; actual Chrome permission denial unverified. |
| 4–5 | Not started. |

Implemented source: public/account pages, verified actor guards, immutable role setup, class creation/editing, random rotatable invite codes, immediate enrollment, ownership/RLS migrations and role dashboards.

Verified locally: 30 focused foundation checks, five installed-Chrome checks, SQL parsing, TypeScript, lint and production build.

Pending for Stage 1: repair and verify the complete password recovery flow. No capacity or monitoring claims have been validated.

Recovery retest (2026-11-24): the user confirmed the email arrives (step 1), but the link still opens Tori Login rather than the new-password form (step 2); changing the password and logging in (step 3) is therefore untested. Earlier server logs showed a failed code callback and later expired one-time links. Tori now has an implicit recovery request and browser callback, but this change has not passed the real hosted flow. Do not mark Task 2 complete.

P01 improvement — make Forgot password work end to end: a fresh link must open “Choose a new password” in the browser that receives it, reject expired or reused links with a clear message, save a valid replacement password, and allow login with that replacement while rejecting the old password. Verify the hosted redirect settings and callback with a real recovery email; add a focused browser regression that covers the callback transition without storing tokens in test output. Keep account enumeration and token exposure protections.

Remaining P01 test audit: (1) hosted recovery link → form → password update → new-password login and old-password rejection; (2) repeat the whole Chrome suite after the recovery change, because the last full run had one transient navigation failure although the focused account rerun passed; (3) preserve the authenticated class browser flow as a repeatable `classes.spec.ts` test (the current hosted flow was a temporary script). Local-only `tests/db/*` and pgTAP checks cannot run against hosted Supabase under their safety guards; equivalent hosted isolation and concurrency probes already passed. Do not count those local-only commands as run.

The user selected hosted Supabase through the web dashboard. Docker is not required. Keep Stage 1 open until the full recovery flow passes.

2026-11-24 initial connection check: the hosted project reached Auth settings (HTTP 200), email sign-in was enabled and email autoconfirm was disabled. Before the user applied migrations, schema probes returned HTTP 404 / PGRST205. No credentials or user records were changed by this check.

Hosted verification used rollback-safe and bounded synthetic fixtures. Seventeen database checks passed for verified identity, immutable roles, teacher ownership, roster privacy, code rotation, removal and rate limiting. Concurrent role setup and five concurrent enrollments also passed. Synthetic rows were removed and verified absent.

Authenticated Chrome checks passed for create, join, rotate, remove, cross-teacher denial, student route denial, long class names, narrow layout and keyboard skip navigation. A separate 200% zoom check showed no horizontal overflow. The user also confirmed teacher/student login and the main class flow.

Setup and test commands: [development guide](development.md). Product scope: [approved design](superpowers/specs/2026-11-18-tori-design.md).
Welcome integration: the app serves the existing welcome-site source at /. Its design, owl artwork, classroom tabs and preview dialog are preserved. The header Log in opens /login; a footer Create account link opens /register. Generated assets are rebuilt by dev/build scripts. The original welcome-site files are unchanged.
Independent review fixes remain covered. Invite generation/HMAC verification runs in PostgreSQL; stored digests are rejected. Security hardening removes Data API access to the hosted DDL event-trigger helper when it exists. Hosted policy and concurrency checks passed; password recovery remains open.
Setup decision: [ADR 0002](adr/0002-hosted-supabase.md). Local-only reset guards remain intact.

2026-11-24 direction: the user chose to resume P02 while P01 password recovery remains open. P02 Tasks 1–3 are checked; Tasks 4–5 remain unchecked. Keep the P01 recovery improvement visible and verify it before claiming foundation complete.

P02 Task 2 completed on 2026-11-24: owning teachers can save incomplete private drafts, reload/edit them, preview all six answer controls, publish immutable public/private snapshots atomically, copy a fresh draft and close an activity. Saving a draft preserves the last publication. Class-then-activity locks and expected revisions prevent stale overwrites. The first-start marker freezes edits/publication; only synthetic SQL fixtures set it in this slice. No exam starts are available.

Authoring verification: 63 unit tests, typecheck, lint, SQL statement parsing and production webpack build passed. The full Chrome suite passed 9/9, including authenticated incomplete-draft reload, selectable previews, retention after preview, six types, points across type changes, publication, copy, closure and forbidden teacher/student access. This supersedes the earlier account-navigation failure; it does not verify the real emailed recovery flow.

Hosted SQL checks passed for mixed snapshots, invalid publication rollback, private-key isolation, direct-RPC validation, UTF-16/whitespace parity, revisions, freeze/copy/closure and anonymous access. Five concurrent HTTP publications produced one immutable version and four HTTP 409 conflicts. An initial custom 40001 error triggered the documented PostgREST 14 retry loop; the versioned conflict migration replaces it with PT409. All three quiz migrations were applied through SQL Editor. Synthetic rollback fixtures and the separate browser/concurrency fixtures were removed; cleanup returned zero remaining synthetic accounts.

Independent review found ambiguous duplicate labels, SQL whitespace validation, points resetting on type change and a very-large-point rounding edge. All were fixed with failing regressions followed by passing checks. The rounding finding was treated as grading correctness within the accepted range; decimal digits now convert exactly to integer hundredths. No review findings are deferred. Start/deadline/retake review was outside this Task 2 slice and remains required for Tasks 3–5.

User-confirmed checks: the teacher editor opens. The user could not confirm retention after preview and requested selectable multiple-choice options; agent-run Chrome checks now verify both, but the user has not yet confirmed the updated UI. See [publication ADR](adr/0003-quiz-publication.md) and [repeatable checks](development.md#quiz-publication-checks).

User check (2026-11-24): the user reports the quiz is working in the teacher account and sees no published exam in the student account. The student class page currently contains a static “No exams yet” message; the activity RLS policy only exposes quiz rows to the owning teacher. A student-facing published quiz list and monitored start flow are pending P02 Task 3/Stage 3 integration. The report does not establish student exam visibility or start behavior.

P02 Task 3 implementation: the hosted development project now has private extension readiness, attempts, one monitoring session per attempt, the atomic reservation RPC, and the active-attempt student-removal guard. A server wrapper parses only public snapshot data. No production readiness issuer, student start action, or player is exposed. Local checks passed: 65 unit tests, typecheck, lint, SQL statement parsing and production webpack build. The initial Turbopack build failed to spawn a process in the sandbox; webpack succeeded with filesystem access.

Hosted SQL Editor check (2026-11-24): the transaction-wrapped `202611190004_attempts_and_pairing.sql` applied successfully. `tests/db/attempt-start.sql` passed under synthetic teacher/student identities, covering enrollment and role denials, stale readiness, one-use readiness, the server's full 20-minute duration, a single active reservation, freeze marker, student table isolation, removal guard and resume after closure. The fixture ended with `ROLLBACK`; the follow-up query showed the original one activity and one version remained. The first migration run exposed `current_time` as a reserved variable name; the corrected `server_now` version succeeded. The fixture also needed a stable transaction timestamp and a privileged freeze-marker assertion because students cannot read authoring rows. All three SQL queries entered during this work were saved in Supabase Private snippets as “P02 Task 3 preflight schema review”, “P02 Task 3 migration - atomic attempts and pairing”, and “P02 Task 3 rollback attempt checks”. Server deadline behavior under Task 4 remains unverified.

P02 Task 3 completed on 2026-11-24: a hosted probe (`tests/hosted/attempt-start.mjs`) fired ten simultaneous `start_quiz_attempt` calls at attempt limit 1; exactly one attempt and one monitoring session were created, nine callers resumed the same attempt, and every result carried the full server 20-minute duration. A concurrent start versus `write_quiz` republication preserved the reserved version: the publication was rejected as frozen (`55000`) and the attempt kept the pre-race version. The probe waits for the seed transaction so the eleven one-use readiness rows are consumed inside their 60-second window. 65 unit tests, lint and both TypeScript projects passed. Synthetic fixture cleanup returned zero remaining synthetic accounts.

P02 Task 4 completed on 2026-11-24: revisioned saves, submit/untimed stop, teacher closure, recovered late drafts, frozen final answers, Unclosed session events and bounded deadline reconciliation exist in `202611190005_answer_finalization.sql`, with wrappers in `apps/web/src/server/attempts`. `tests/db/answer-finalization.sql` passed after four corrections (a same-statement snapshot, a nonexistent `jsonb_object_length`, a validator subquery that returned null, and variable/column shadowing in `submit_attempt`/`teacher_close_attempt`); `202611240002_answer_validation_fix.sql` reconciled the hosted functions. A hosted probe (`tests/hosted/attempt-finalize.mjs`) fired five simultaneous `save_answers` calls at revision 0; exactly one produced revision 1 and four returned `PT409`. A save racing `submit_attempt` lost the lock, was rejected with `55000`, and the stored answer matched the last accepted save; submission ended monitoring and a post-submit save was rejected. `202611240003_deadline_job.sql` schedules `reconcile_deadlines(100)` every minute through pg_cron and the job is active; the RPC stays owner-only. Synthetic fixture cleanup returned zero remaining synthetic accounts. 71 unit tests, lint, both TypeScript projects and SQL statement parsing passed.

P02 Task 5 (in progress): added `202611190006_grading_release.sql` (review/release tables and RPCs), `apps/web/src/server/grading/release.ts` (plus `review.ts`/`grades.ts` aliases) with student-grade projection and highest-finalized-score helpers, `tests/unit/grade-release.test.ts` and the rollback-only `tests/db/grading-release.sql` fixture. The hosted migration applied, but the rollback-only fixture surfaced SQLSTATE `42702` (ambiguous `earned` parameter) in `confirm_held_points`; `202611240004_grade_release_fix.sql` replaces the two adjustment function bodies and the original migration is corrected for fresh projects. 75 unit tests, lint, both TypeScript projects, production build and SQL statement parsing pass. The fix migration was applied and the fixture rerun passed: the user confirmed no errors and no `FAILED:`, and the synthetic-user count was 0. Teacher/student grade UI and `grading.spec.ts` e2e remain before Task 5 can be checked.

Task 5 page work (in progress): teacher review and student released-grade routes and navigation exist. Review exposed unreleased per-question SELECT access and a pending-point bypass in bulk release. `202611240005_grade_review_context.sql` and `202611240006_grade_review_safety.sql` add frozen grading context, highest-released totals, teacher-only raw grade rows, complete-grade release checks, revision conflicts and adjustment audit history. The user ran both migrations and confirmed both succeeded. No hosted SQL was executed by the agent in this continuation.

Teacher pages now read without mutations, show only submitted/timed-out attempts from frozen answers, prepare objective grades through an explicit Server Action, preserve existing reviews and show each student's highest finalized score. Manual decisions submit expected revisions and reject stale tabs; released edits require re-release. Students see only the highest released score, without questions/keys or a start action. The rollback fixture now uses the current four-argument adjustment RPCs and checks frozen context, forged denominators, pending/bulk release safeguards, revision conflicts, audit access and highest-score projection. The opt-in browser fixture provisions four synthetic accounts and three attempts (released 7/10, pending retake, lower retake), with bounded cleanup SQL. Local checks pass: 90 unit tests, lint, both TypeScript projects, SQL statement parsing and production build. The signed-out grading Chrome check passes; the authenticated grading case was skipped because the user has not yet seeded its fixture. Hosted rollback verification, authenticated browser execution, cleanup and user UI confirmation remain pending. Keep Task 5 unchecked.

User-confirmed follow-up: the updated `tests/db/grading-release.sql` completed without errors/`FAILED:`. The browser seed has not been confirmed applied; the user asked to open it in VS Code, and the agent invoked VS Code for the exact generated seed file. Authenticated Chrome execution and cleanup remain pending.

The user subsequently confirmed the browser seed succeeded. The first authenticated grading run verified initial released 7/10, explicit preparation, pending release denial, manual confirmation and a stale-tab rejection, then failed because its alert selector matched both the actual error and Next.js's route announcer. A second run completed the grade lifecycle but stalled looking for logout on an access-denied document. These were test-harness issues: the selector now targets the actual error, and isolation testing navigates back to the dashboard before logout. The user ran bounded synthetic-retake reset SQL and confirmed zero remaining retake grade rows before each clean retry. No hosted SQL was run by the agent.

P02 Task 5 completed on 2026-11-24: the complete `grading.spec.ts` Chrome suite passed 3/3. It verifies signed-out guards, explicit preparation, pending release denial, released 7/10 surviving a pending/unreleased higher retake, release of 9/10, lower retake preservation, stale-review rejection, hiding an edited released grade until re-release, teacher highest finalized totals, owning/other teacher and student isolation, raw-grade/key denial and narrow layouts. The development server logged aborted-request `ECONNRESET` messages while test browser contexts were being closed; no assertion failed. All 90 unit tests, lint, both TypeScript projects, SQL statement parsing and production build passed. The user confirmed the updated rollback SQL passed, both page/safety migrations applied, the browser seed succeeded, and final bounded cleanup succeeded with `remaining = 0`. Task 5 is now checked. User-operated grade-page visual confirmation is separate and has not been claimed. Stage 3 must still implement real extension readiness/player/monitoring; P01 Task 2 password recovery and the 30-student capacity test remain open.

Localhost follow-up: the development server serves `http://127.0.0.1:3000` (login returned HTTP 200). The user confirmed teacher review opens even without attempts, student released grades opens, and there is no student Start button. The user has not yet checked the teacher review URL while signed in as a student; directions were requested. These confirmations do not establish a real student exam-taking flow.

User-confirmed access follow-up: opening the teacher review URL while signed in as a student did not expose teacher controls. All three user-operated localhost checklist items are now confirmed; this supplements the automated grading/isolation checks without claiming a real exam-start flow.

2026-11-25 account UI refinement on the isolated main worktree: login and registration now follow Figma frames 43:2 and 43:27, including local Nunito fonts, exact supplied owl/face/pointer assets, peach introduction panel, white account card, labels, placeholders and copy. The user explicitly requested the exact frames including their welcome owl artwork; this approval applies to these account pages. Existing server actions, field constraints and notice handling remain in use. The layout stacks below 761px and adjusts panel/card spacing at intermediate widths. Browser checks confirmed loaded local assets/font, no horizontal overflow in the inspected mobile/tablet/laptop layouts, and the registration card's exact 536 by 674 geometry at (762,113) in a 1440 by 900 viewport. Account submission and hosted recovery were not retested; password recovery remains open.

2026-11-25 Stage 3 branch preflight: fetched the user's existing remote `monitoring` branch and checked it out tracking `origin/monitoring`; confirmed it contains Stage 2 commit `044c8ed`. The untracked `welcome-site/.openai/` directory is untouched. The local handoff commit on `main` was not reset or overwritten.

P03 Task 1 backend increment: added strict safe shared pairing/contact schemas; exact website/extension origin checks and 2 KiB streamed JSON bounds; verified website challenge issuance; a separate server-only Supabase client for service-role-only extension redemption/contact; and `202611190007_monitoring_protocol.sql`. The migration stores only 256-bit challenge/token hashes, enforces replay/expiry/binding and per-student challenge budgets, and wraps the existing reservation transaction to bind the credential atomically to the reserved attempt/session. Re-pair/resume revokes prior credentials only after successful binding; contact rejects ended/expired attempts without changing completion, grades or deadlines. `tests/db/pairing.sql` is a bounded synthetic rollback fixture, not hosted evidence.

Agent-run checks: the focused pairing suite first failed because the implementation did not exist; after implementation all 103 unit tests passed, web/contracts typecheck passed, lint passed, all SQL files passed statement parsing, and the production webpack build passed (`npm.cmd run build --workspace @tori/web -- --webpack`). PowerShell blocks `npm.ps1`, so checks use `npm.cmd`; no execution-policy change was made. The installed-Chrome signed-out HTTP guard passed 1/1: website pages cannot issue a usable challenge, redeem a connection or send contact without the required identity/origin/capability. This does not prove successful extension pairing. SQL parsing does not validate PL/pgSQL bodies/RLS. Hosted migration, rollback fixture, Stage 2 reservation/finalization compatibility reruns and authenticated extension Chrome pairing remain unverified.

Documentation check: 57 relative file links across the ten changed Markdown documents resolved. No Mermaid diagram bodies were changed; no diagram renderer was run.

User-confirmed hosted follow-up (2026-11-25): the user reported **Works** for `202611190007_monitoring_protocol.sql`, **Works** for the complete rollback-only `tests/db/pairing.sql`, and **Both work** for the separately rerun `tests/db/attempt-start.sql` and `tests/db/answer-finalization.sql`. These are user-run SQL Editor results, not agent-executed hosted SQL. They supersede the pending migration/rollback status above; they do not establish authenticated HTTP/extension pairing, automatic credential renewal, Chrome storage behavior or post-wrapper concurrency. No Stage 3 task checkbox is complete yet.

2026-11-25 checkpoint: at the user's request, committed the backend increment as `84fc827` (`Implement Stage 3 authenticated pairing backend`) on `monitoring`. It was not pushed. The unrelated untracked `welcome-site/.openai/` directory was excluded.

P03 Task 1 extension increment: added `apps/extension` with a pinned TypeScript/esbuild build, stable public unpacked ID `micnaegjnmkjgfgfamcnbhiakoibppba`, `storage` plus the exact Tori localhost host permission only, an isolated allowed-page bridge, independently validated worker sender/version/tab/frame binding, serialized pair/contact/clear, trusted session-only usable credentials, and a pairing/status popup. The popup and `/student/extension` readiness page explicitly say this is pairing only, not active behavior monitoring. The setup page can pair an explicitly supplied class/activity context after normal server checks; it exposes neither a published-exam list nor a start action. Login/logout/account changes signal local state clearing without changing server attempt completion.

Agent-run verification: the extension and website bridge suites first failed before implementation; all 115 unit tests then passed. Web/extension/contracts typecheck, lint, extension build and production webpack build passed. An installed Chrome 158.0.8127.88 test used a disposable test profile, the pipe-only experimental extension-loading API and synthetic Tori HTML/HTTP responses; it verified the actual extension-origin header, stable ID, top-level bridge, safe replies, trusted session storage/content-script denial, empty persistent storage, popup keyboard/compact layout, same-tab reload, account/logout cleanup and foreign-page/unsupported-version rejection. It did not call Supabase or use real credentials and does not prove authenticated hosted pairing or the React readiness page's signed-in flow.

Full Chrome suite: the default seven-worker run had three 30-second navigation timeouts (account entry, notices and signed-out grade guards); serial rerun passed **10/10 runnable tests**, with **5 authenticated authoring/grading fixture cases skipped** because no fixtures were provided. The focused extension test was rerun and passed after adding the direct content-script session-access denial check. No default worker/timeout setting was changed; use the documented `--workers=1` on this laptop.

Final increment checks: all 115 unit tests, all three workspace typechecks, lint, the extension build and SQL statement parsing passed again. Seventy relative file links across ten changed Markdown documents resolved; no Mermaid diagram body changed or diagram renderer ran. No new SQL migration was added by the extension increment.

Remaining gate: manual user installation/setup UI review and authenticated hosted website → extension → backend → atomic start/resume, negative identity/version/origin cases and post-wrapper concurrency. Task 1 remains unchecked. No focus observations, heartbeat loop, credential renewal, event queue/gap recovery, exam player or teacher reports were added in this increment. The agent did not change `.env.local`, apply new hosted SQL or push commits. Extension install/update instructions and exact secret-variable names are in the [development guide](development.md#chrome-extension-development); never send the service-role key in chat.

User-confirmed manual extension follow-up: **Works** for installing the unpacked extension with the expected public ID and opening the popup with its unpaired/pairing-only explanation. The student setup-page check was not completed: the user could not reload Tori because the runner stopped the initial dev server at its 120-second background timeout. This is an environment interruption, not a confirmed UI failure. The server was restarted with a longer background lifetime; the student's Check extension/no-Start confirmation remains pending.

Popup UI correction (2026-11-25): the user supplied a screenshot of a narrow, vertically scrolling toolbar popup. A failing installed-Chrome regression reproduced a 150 px root/body viewport instead of the intended 360 px width. Removed the viewport-width clamp and set the popup root's explicit intrinsic width; reorganized the existing ivory/rose styling into an owl-branded header, compact connection-status card, primary setup link, aligned secondary controls and collapsed technical details. Reused the existing local owl SVG; no permissions, pairing endpoints or monitoring behavior changed.

Popup verification: rebuilt the unpacked extension; all 115 unit tests, all workspace typechecks and lint passed. The focused installed-Chrome test passed root/body width regression, 360×600 overflow checks, owl asset loading, keyboard focus, unpaired/ready/active-contact/error/retry states and expandable ID details. Normal-text color pairs passed a 4.5:1 WCAG AA contrast check. The new screenshot was visually reviewed. These automated layout checks render the actual packaged extension popup as an extension page; Chrome's experimental toolbar-action trigger was unavailable, so the user's reloaded native toolbar popup still needs confirmation. The broader Chrome suite and web production build were not rerun for this popup-only correction; the extension build was rerun.

Toolbar-logo follow-up: at the user's request, exported the existing `apps/web/public/tori-face.svg` owl face as transparent 16/32/48/128 px PNGs in `apps/extension/icons/`, trimming only transparent export margins. Added the same images to manifest application icons and `action.default_icon`; no public ID, permissions or artwork design changed. The build checks PNG signatures/dimensions and copies the icons into the unpacked bundle. A failing Chrome assertion first confirmed the missing manifest icons; after implementation, the focused Chrome test verified all four packaged images decode at their declared sizes and both icon mappings match. All 115 unit tests, typecheck, lint and extension build passed again. Native toolbar/popup appearance after the user's extension reload is still awaiting confirmation.

User-confirmed visual follow-up: after reloading the extension, the user reported **Works** for the normal-width popup, owl header, readable status card and side-by-side controls, and **Works** for the owl face replacing the T placeholder in Chrome's toolbar/extension listing. These confirm the native appearance correction only; the student website setup check and authenticated hosted pairing/start gates remain pending.

Task 1 remains unchecked. The extension, allowed-page bridge, popup/readiness UI and session-only credential storage exist; automatic credential renewal, the authenticated hosted pairing/start round trip and the student start/player do not. `SUPABASE_SERVICE_ROLE_KEY` and `TORI_EXTENSION_ID` are documented in `.env.example`; the agent did not read/change `.env.local`, request a key in chat or apply hosted SQL. Protocol/secret boundaries: [monitoring protocol](monitoring-protocol.md), [ADR 0005](adr/0005-monitoring-pairing.md), [setup/checks](development.md#monitoring-pairing-backend-checks). Challenge/readiness/credential expiry cleanup still needs completion before pilot use; no monitoring-coverage or 30-student-capacity claim is made.

User-confirmed student setup-page check (2026-11-25): the user reported **Works** for the signed-in Student `/student/extension` **Check extension** flow — it confirms extension reachability and shows no student Start action. Additional user observations, all expected for this pairing-only increment: pressing the popup **Check contact** button reports status but does not pair (pairing is initiated from the website setup page with an explicit class/activity context); while logged in the setup flow opens but still offers no behavior monitoring; while logged out the page asks the user to log in first. These confirm UI gating only. The authenticated hosted pairing/start round trip, atomic attempt reservation and post-wrapper concurrency remain unverified, so Task 1 stays unchecked.

Hosted verification harness prepared (2026-11-25): at the user's choice, added `docs/hosted-pairing-check.md`, `tests/db/hosted-browser-fixture.sql` and `tests/db/hosted-browser-cleanup.sql`. The fixture commits synthetic teacher/student users (by email), class, enrollment and published quiz so a real signed-in Chrome profile can pair; unlike the earlier rollback-only `pairing.sql` it leaves data for the browser check and is removed by the cleanup script. Its verification block consumes the real browser-created readiness through `start_quiz_attempt`, checks atomic attempt/session binding and replay denial, then rolls back. The guide covers pair/contact/persistence, wrong-activity, signed-out and foreign-page negatives, plus cleanup, with a numbered user-report format. Agent-run check: all SQL files, including both new ones, pass statement parsing; parsing does not validate PL/pgSQL bodies or live hosted behavior. No hosted SQL was run by the agent and no secrets were requested.

Pairing setup follow-up: the user reported that the activity-specific Pair for readiness action returned the generic pairing-denied message. A signed-out localhost HTTP probe after adding safe stage-specific errors confirmed missing/invalid `TORI_EXTENSION_ID` configuration, before login/database evaluation. This does not establish whether downstream redemption is configured. The agent did not read/change `.env.local` or request credentials. The setup UI now always shows Pair for readiness; without a valid activity context it explains what is missing and provides labeled development-only class/activity ID fields rather than silently hiding the action. This adds no exam list/start action and retains all server authorization. The client displays bounded, server-authored failure messages; raw exceptions/database details remain withheld. Verification: 120 unit tests, workspace typechecks, lint, production webpack build and 3 focused Chrome tests passed. User confirmation of the updated signed-in UI and a successful authenticated hosted pairing remains pending; Task 1 stays unchecked.

User-confirmed authenticated pairing: after privately configuring the extension ID and a modern Supabase secret API key under the current server-only `SUPABASE_SERVICE_ROLE_KEY` environment name, the user reported **Paired for readiness** in the Chrome extension and **Last contact confirmed: paired for readiness**, with a credential expiry and the explicit no-monitoring-coverage note, on the website. This establishes successful real hosted challenge issuance/redemption and the displayed readiness state; it does not establish attempt start/resume, post-wrapper concurrency, coverage or renewal. The agent did not read or receive the key. Follow-up checks passed: 120 unit tests, lint, production webpack build and 3 focused Chrome tests; typecheck initially raced with build-generated `.next/types` files and passed when rerun after the build. Task 1 remains unchecked.

Hosted verification harness correction: removed the premature verification block from the committing seed file and added separate rollback-only `tests/db/hosted-browser-verify.sql`. Fixed the old invalid credential join, missing temporary-table grants and `auth.users` lookup after role switching. The new script scopes selection to the synthetic activity/extension and fresh, unconsumed, unrevoked readiness; checks first start, exact atomic credential binding, replay denial, fresh-RPC re-pair/resume of the same attempt/session, single-attempt count, prior-connection revocation, active contact and ended-contact denial. Capabilities remain temporary and unprinted. The guide now instructs preparing SQL before browser pairing and running within 15 seconds, without changing production expiry/contact thresholds. These are SQL-role simulations using real browser-created readiness, not an authenticated browser start or concurrency test. Agent checks: all SQL statement parsing passed and 18 local links in the guide/documentation index resolved. Hosted execution of the corrected script is pending; no migration, plan checkbox or hosted data was changed by the agent.

User-confirmed hosted verification follow-up: the user reported **PASS** for `tests/db/hosted-browser-verify.sql`. This confirms the script's sequential SQL-role start/resume, atomic binding, replay denial, single-attempt count, credential revocation, active contact and ended-contact denial checks using browser-created readiness. The script rolls its mutations back. This is user-run hosted evidence, not an agent-run test, authenticated browser exam start or concurrent-start result. Post-wrapper concurrency and final synthetic cleanup remain pending; Task 1 stays unchecked.

Post-wrapper concurrency probe prepared: `tests/db/hosted-concurrency-seed.sql` commits ten distinct synthetic readiness/credential rows scoped to the existing disposable student/activity; `tests/hosted/pairing-concurrency.mjs` validates the explicit project and synthetic login, then fires ten simultaneous authenticated HTTP starts through the public Stage 3 wrapper and checks exactly one attempt/session, one first reservation, nine resumes and the full server duration. The SQL Editor seeds only after the probe signs in; the user presses Enter immediately after commit to stay inside the 20-second contact window. The seed/HTTP test is not rollback-only, and the existing hosted cleanup script must remove the committed synthetic attempt. Agent checks: SQL statement syntax and Node syntax passed; live concurrency and cleanup remain user-run/pending. Task 1 stays unchecked.

Hosted concurrency first run failed before seeding: the user reported SQLSTATE `23514` on `extension_readiness_check`; the seed used separate `clock_timestamp()` calls so `expires_at` exceeded the exact `issued_at + interval '60 seconds'` constraint by a microsecond. The user then pressed Enter and all ten HTTP calls returned `42501` because no readiness was committed. This is a harness timestamp defect, not a passed or failed concurrency result. The seed now captures one `v_now` for issuance, contact and exact expiry; SQL statement parsing passes. Check the fixed synthetic readiness IDs and attempt count are zero before retrying. Task 1 remains unchecked.

User-confirmed post-wrapper concurrency follow-up: after confirming zero seed/attempt rows from the failed run, the user reran the corrected seed and reported successful commit. Ten simultaneous authenticated student HTTP starts returned one success and nine `42501` denials. Read-only hosted SQL then showed **one attempt, one monitoring session and one bound credential** for the synthetic activity. The first successful binding revokes competing pre-issued credentials, so nine denials are expected rather than nine resumes. The probe assertion was corrected to allow only revoked-credential denials while requiring one first reservation and no duplicate attempts/sessions; the corrected probe was not rerun. This is evidence against double reservation under this bounded race, not a complete browser start flow or capacity claim. Synthetic cleanup and any remaining Task 1 negative browser checks remain pending; Task 1 stays unchecked.

User-confirmed cleanup follow-up: the hosted `tests/db/hosted-browser-cleanup.sql` returned `remaining_synthetic_users = 0`. This confirms the two disposable auth users were removed according to the cleanup query; the agent did not inspect hosted tables or run the cleanup. The bounded pairing/concurrency fixture is no longer available for further browser negatives without recreation. Task 1 remains unchecked: authenticated browser start is not exposed yet, and negative real-Chrome pairing checks (wrong identity/activity/origin/version, replay/expiry) are not all confirmed against hosted APIs.

## Stage 3 Task 2 — local focus observation (2026-11-25, partial)

The user approved adding `notifications`. Implemented strict local observation/context contracts, a pure elapsed-time focus reducer and synchronous MV3 Chrome adapters. Only a validated **active** server contact supplies attempt/session context; provisional readiness never collects behavior. Window/tab/minimize/closed-target signals merge into one departure; all signals must clear before return. Ambiguous window focus settles after 250 ms without shifting the original timestamp. At least 5,000 observed milliseconds produces one critical event, including when return beats a delayed threshold callback; 4,999 ms and fractional values below 5,000 remain brief.

Capabilities remain session-only. The credential-free local journal is restricted to trusted extension contexts, bounded at 5,000 observations with an explicit loss counter, and expires records after 24 hours on the next worker check. Persist departure/warning attempts before requesting notifications; denied/failed/accepted API outcomes never claim the alert was seen. Observer writes share pairing's serialization so logout/account cleanup cannot be undone by late writes. Same-student re-pair/update/browser exit retains unsent records; explicit Forget/logout/another identity clears them, including when browser exit has already removed the capability. Expired/rejected credentials stop collection without silently deleting pending records.

Corrected the initial draft before this handoff: it incorrectly observed provisional readiness, used nullable attempt context, allowed window focus alone to end a tab departure, inferred continuous absence from stopped-worker elapsed time, and silently trimmed queue overflow. The final reducer records unknown intervals without durations on worker recovery, clock anomalies or delayed observation. The local uncertainty event is not the future >30-second transport-gap classification.

Agent-run verification: **144 unit tests across 24 files**, workspace typecheck, lint, extension bundle/stable-ID/permission checks and production webpack build passed. Three focused Chrome tests passed with `npm.cmd run test:e2e -- tests/e2e/extension-pairing.spec.ts tests/e2e/pairing.spec.ts --workers=1`. The installed-Chrome synthetic-server test proves readiness produces no records; active tab departure/one critical/return; active refresh; actual worker termination via CDP and wake through a tab event; trusted local/session isolation; logout cleanup; and retained journal/session-token loss after closing/reopening the isolated Chrome profile. The pipe-only test extension must be explicitly loaded again after browser restart; retaining the same public ID preserves its journal. No worker DevTools window was opened. Unit adapters cover notification denial/failure, storage failure, clock/late-execution uncertainty, overflow, expiry, serialized cleanup and distinguishing an observed tab-close event from a target merely missing/moved from its window. Documentation check: 71 local links/Markdown anchors resolved across the 11 touched documents; existing diagrams were not changed or rerendered.

No hosted writes/migration, secret-file reads, real student data or capacity probes were performed. Physical laptop sleep/wake, minimize/other-app focus, natural idle-worker suspension and OS notification visibility/denial are **not checked**, not user-confirmed passes. The complete authenticated player/start/stop lifecycle, target navigation handling, credential renewal, ingestion/acknowledgements, server gap classification, authenticated late recovery and reports remain Tasks 3–5 work. Task 2 stays unchecked; no monitoring-coverage claim. Protocol/architecture, setup/privacy notes and [ADR 0006](adr/0006-local-focus-observation.md) describe the partial boundary.

### Physical-check harness and natural idle calibration

Added `tests/manual/focus-chrome.mjs` and [manual instructions](manual-focus-check.md). The harness opens only a fresh temporary Chrome profile and supplies bounded synthetic responses through its own loopback response-only proxy; it never forwards HTTP or HTTPS CONNECT requests. Its per-run nonce protects the test-page read/reset/finish controls. No real server, login, environment file, hosted fixture or production Start bypass is involved. Only synthetic redacted journal fields appear in the page/finish summary, not credentials or a claimed test verdict. Closing/finishing removes the owned temporary profile and proxy.

The first Playwright-driven self-check **failed** to observe natural idle termination within 65 seconds. Inspection of the installed Playwright implementation confirmed that it automatically attaches to service workers, which changes suspension behavior. Replaced only this test driver with direct pipe CDP: attach the test document, never the worker, and assert worker targets report `attached: false`. Fixed the experimental storage command's browser-context requirement by sending it through the document session.

Agent-run `node tests/manual/focus-chrome.mjs --smoke` then **passed**: synthetic active binding, blocked website-origin contact and HTTPS escape, natural idle termination without keepalive polling/forced termination, real tab-event wake, recovered uncertainty, exactly one critical at an observed duration of at least five seconds, return and journal-view control. `node --check tests/manual/focus-chrome.mjs`, lint and all **144 unit tests** also passed. This closes the **headless natural-idle mechanics** evidence gap, not the remaining physical laptop/OS checks. No production web/extension source changed in this harness increment; the earlier production/extension builds and focused Chrome checks were not repeated for it.

Physical other-app focus, minimize, laptop sleep/wake, native notification visibility/suppression and actual Chrome permission-denied behavior still need explicit confirmation. Task 2 remains unchecked; do not interpret the self-check or synthetic journal as a user-confirmed result or monitoring-coverage proof.

### User feedback and testing hold (2026-11-26)

The user confirmed **Works** for the short/long other-application focus case. Minimize was **inconclusive** (“i cant confirm it clearly”); sleep/wake was **inconclusive** (“im not sure about the outcome”); notifications were **Not checked**. These are not passes for minimize/sleep or evidence of notification denial.

Started a test-only plain-language count/frozen-result refinement because the raw journal was difficult to interpret. That latest harness UI revision has **not been syntax/lint/smoke rechecked**; the earlier successful natural-idle self-check predates this refinement. The user then explicitly requested holding the tests. Testing is **paused**; a graceful close was requested for only the owned isolated Chrome test window. No further checks were run after that request. Do not resume tests or reopen the harness until the user asks; when resumed, verify the latest harness revision before requesting another physical case. Task 2 stays unchecked.

Handoff update (2026-11-26): the isolated test window subsequently closed and its background harness completed. Its last output was “Chrome closed before the final journal read,” so no additional physical outcome or final counts were established. Updated [next-session handoff](session-handoff.md) with the explicit testing hold, per-case user feedback, dirty/new-file map, unverified totals/freeze controls and permission-gated continuation. Documentation-only handoff work did not resume tests, builds or browser sessions; no commit/push was made.

### Resumed harness verification (2026-11-26)

The user requested reopening localhost/reviewing the current state and explicitly chose **Resume harness checks** in the interactive question, lifting the prior testing hold. Started `npm.cmd run dev` and opened the normal login page separately from the test harness. Preserved the uncommitted focus increment and unrelated `welcome-site/.openai/`.

The first rerun found one failing restart unit test: `vi.clearAllTimers()` resets the fake clock to its initial real date; deriving wake time from that reset date accidentally simulated over 24 hours, expiring the journal. The test now captures its intended wake timestamp from the observer before clearing timers. No production retention rule or observer behavior was weakened. All **144 unit tests** then passed; lint, Node syntax and extension build passed.

The latest harness `--smoke` passed readable totals, **Stop and show result**, capability removal, natural unattached worker idle stop/wake, recovery uncertainty, exactly one critical/return and journal immutability after leaving the frozen target. Aligned the page/manual guide with stopping before returning to OpenCode; technical JSON is optional. These checks verify the previously unfinished refinement, not a physical minimize/sleep/notification pass. Next manual case is **minimize only**, followed separately by sleep/wake and notifications. Tasks 1–2 remain unchecked; no hosted writes, new permissions, production Start action, commit or push were made in this continuation.

### Minimize regression and correction (2026-11-27)

The user confirmed testing the isolated window after reset, but reported **0 departures / 0 critical / 0 returns**, with no unknown or dropped records. This is not a minimize pass. A test-only native-window control and `--minimize-check` reproduced the empty journal even though Chrome confirmed `minimized` then `normal`. The adapter did not listen for window-bounds changes; on this Windows Chrome path, focus events alone were insufficient. Added synchronous `chrome.windows.onBoundsChanged` sampling without adding permissions or collecting other-window contents. A regression covers bounds-only minimize/restore and merged counts.

After rebuilding the extension, the headed native-window check passed twice: **1 departure / 1 critical / 1 return**, about **6.02 seconds**, no unknown intervals, duplicate criticals or dropped events. The latest check clicks the page control and verifies its frozen readable result, not just the helper. The fixture proxy also handles reset sockets while rejecting HTTPS tunnels, avoiding an unhandled `ECONNRESET` seen in the first native-check attempt. All **145 unit tests**, workspace typechecks, lint, Node syntax, extension build, three focused Chrome tests and the headless natural-idle/freeze smoke check passed after the adapter fix. The production web build was not rerun; web source was unchanged in this continuation.

Closed the old owned test harness through its protected Finish action; its empty frozen result was retained as a failed observation attempt, not a new pass. Personal Chrome and hosted data were untouched. The corrected physical minimize outcome is still awaiting user confirmation; sleep/wake and notification checks remain pending. Tasks 1–2 remain unchecked.

User-confirmed corrected minimize follow-up: the user selected **Works** after
clicking **Run six-second minimize** in the rebuilt isolated Chrome window. They
confirmed native minimize/restore and frozen **1 departure / 1 critical / 1 return**
(~6 seconds), with no unknown intervals, duplicate criticals or dropped records.
This is a user-confirmed harness-driven native minimize case, not a physical
sleep/wake or notification-visibility result. Next physical check is sleep/wake;
Task 2 remains unchecked. Changes are uncommitted and nothing was pushed.

User-reported physical sleep/wake follow-up: in the isolated synthetic test, the
user reported the frozen summary **0 departures, 0 critical events, 0 returns,
1 unknown interval with duration not measured, no duplicate critical events and
0 dropped records**. The reported summary is consistent with preserving unknown
coverage rather than inventing a continuous departure during sleep. This is a
user-reported outcome, not evidence of notification visibility, delivery, or
complete monitoring coverage. Task 2 remains unchecked; notification checks and
the other remaining Stage 3 gates are still pending.

User-confirmed notification visibility: during the isolated synthetic six-second
minimize case, the user reported **Yes, I saw it** for the visible “Return to your
Tori exam” notification. The user did not report the warning API outcome or test
OS suppression / Chrome permission denial; do not infer either. Task 2 stays
unchecked pending the remaining required checks and integrated monitoring.

User-reported notification-suppression exercise: following the instruction to
temporarily turn off Chrome notifications in Windows, the user reported **no
visible warning** and a frozen summary of **1 departure / 1 critical / 1 return**,
12.7 seconds observed away, zero unknown intervals, no duplicate criticals, zero
dropped records, and warning API result **accepted**. API acceptance is not
evidence of visibility or actual Chrome permission denial. The user confirmed
restoring the original Windows notification setting. Task 2 remains
unchecked; Chrome's actual permission-denied outcome remains unverified in real
Chrome.

## Stage 3 Task 3 — active ingestion backend (2026-11-27, partial)

Added `/api/monitoring/events`, strict shared batch/ack schemas, and `202611190008_monitoring_events.sql`. The transaction reuses active contact authorization; accepts out-of-order and exact retried events, rejects cross-binding and changed ID/sequence reuse, and supports prior-connection events for the same still-active attempt under a fresh bearer. Private gaps close on contact or session end only when strictly over 30 seconds; they are not departure, submission, or grading signals. No new privilege client, extension permission, player, or Start/list action.

Agent checks: all 153 unit tests, workspace typechecks, lint, SQL statement parsing, extension build, and an isolated production webpack build without env files passed. The new ingestion fixture and existing pairing, attempt-start, and answer-finalization fixtures passed in disposable PGlite PostgreSQL with synthetic Auth prerequisites (no pg_cron); zero fixture users remained. This does not verify hosted Supabase/PostgREST, production load or Chrome delivery. No hosted changes or new Chrome tests were run; localhost was left running.

Task 3 remains unchecked. Next: wire the persistent journal to bounded batch upload, exact-ack removal, heartbeat/retry and durable overflow reporting; follow with authenticated after-end recovery and Chrome offline/restart checks. See the [ingestion protocol](monitoring-protocol.md#active-ingestion-and-transport-gaps-task-3-partial).

User-confirmed pairing follow-up: readiness pairing worked after switching to the synthetic student account, and hosted cleanup returned `remaining_synthetic_users = 0`. This verifies pairing and cleanup only, not Task 3 event delivery.

### Extension upload, acknowledgement and retry (2026-11-27)

Added `event-queue.ts`: active-only, bounded upload every ten seconds, empty-queue contact, original-ID retry and exact-ack removal from the latest private journal. Fetch runs outside the shared storage/observation queue; late replies cannot restore logout or revoke a new pairing. Retry/rate-limit state survives worker restart in trusted session storage. Invalid/conflicting batches pause upload without deleting records; denial removes the capability and stops observation, retaining the journal. Focus samples preserve the transport failure badge. No new dependency or permission.

Agent verification: **171 unit tests**, all workspace typechecks, lint, extension build, isolated production webpack build without env files, **four focused Chrome tests**, Node harness syntax and the revised natural-idle smoke passed. The new installed-Chrome recovery case uses only synthetic responses: provisional readiness produces no automatic traffic; offline focus records persist across actual worker termination; a simulated committed-but-lost acknowledgement retries the same IDs without duplicate server records; acknowledgements drain the queue; empty-queue contact and logout cleanup work. Unit regressions also cover backwards-clock retry scheduling, storage failure and preserving transport error badges during focus samples. The focus harness now returns synthetic upload failures to retain readable counts, and uses a synthetic 60-second server retry window for natural worker suspension. These are not physical user, hosted delivery or load-test results.

Task 3 stays unchecked. Remaining: scoped overflow/loss delivery, renewal, authenticated after-end recovery, hosted migration/checks and integrated Chrome end-to-end recovery. No hosted writes, secret reads, Start/list exposure, commit or push. Localhost remains running; separate login/password-field changes and `welcome-site/.openai/` were left untouched.

Documentation checks: 86 relative links/anchors across the 11 changed Markdown files resolved; no diagrams changed. The login page still returned HTTP 200 after verification.

### Scoped overflow reporting (2026-11-28)

The worker records an overflow notice alongside the 5,000-record journal when it evicts an unacknowledged record. Scope comes from the evicted record, not the active attempt. The server stores the highest count per report ID separately from focus and transport gaps. An exact acknowledgement clears only the sent count, so subsequent evictions survive delayed replies. This records eviction before acknowledgement, not proof that the server never received the record. Updated the still-unapplied migration `202611190008`; no hosted writes, Start/list action, new permissions or dependencies.

Agent checks: 175 unit tests, workspace typechecks, lint, SQL statement parsing, extension build and isolated production webpack build passed. The updated ingestion, pairing, reservation and finalization rollback fixtures passed in disposable PostgreSQL with zero synthetic auth users left. These are not hosted results. The unit test exercises the actual 5,000-record limit; the first headless recovery run with a full journal repeatedly transferred through CDP missed its 5-second focus assertion, so full-journal Chrome timing remains unverified.

All four focused Chrome checks passed across the initial run and the focused recovery rerun. The passing recovery case seeds only reducer-generated overflow notices into an isolated Chrome journal: reports stayed pending offline and across worker restart, a lost acknowledgement retried the same report ID without increasing the server count, the exact acknowledgement removed it locally, and another attempt's notice wasn't sent. Hosted verification and renewal remain next gates.

### Active credential renewal (2026-11-28)

Within the final 60 seconds of a valid active credential, Chrome prioritizes contact and updates its stored expiry from the response. Migration `202611190009_monitoring_renewal.sql` wraps the existing locked authorization and extends the same bearer for 15 minutes without changing the attempt, deadline, session or token hash. Provisional, expired, revoked and ended credentials cannot renew; an early contact doesn't extend expiry. Temporary contact failures return `503` and retain the queue and binding for retry; stale same-binding replies cannot shorten a confirmed expiry.

Agent verification: 180 unit tests, typecheck, lint, both builds, SQL statement parsing, four rollback fixtures in disposable PostgreSQL with zero synthetic users, and four focused Chrome checks passed. Synthetic Chrome uploaded after the original expiry and retained offline/restart/overflow recovery behavior. Localhost login still returned HTTP 200; no hosted migration, change to the personal Chrome profile or student Start/list action. Task 3 remains unchecked: authenticated after-end recovery and hosted integration remain.

### Authenticated after-end recovery (2026-11-28)

Added `POST /api/monitoring/recovery` for a verified student's website session, `202611190010_monitoring_recovery.sql` for one hashed grant per ended attempt, and a `recovery: true` branch on `/api/monitoring/events`. The extension proposes only a hash of a fresh secret for up to 20 journal candidate attempts; the server selects one ended, enrolled, same-student attempt paired with the configured extension within 24 hours of `least(ended_at, deadline_at)`. The grant lasts at most 15 minutes and never past that cutoff. Uploads recheck the hash, extension, ended attempt/session, membership and window under class-then-attempt/session locks; only observations at or before the effective end are stored, and observations/overflow notices are marked `received_after_end`. Recovery cannot update contact, renewal, deadlines, submission, final answers, completion or grades, or reopen the attempt. The extension keeps the grant and secret in trusted session storage, sends no heartbeat during recovery, and records a local cutoff after drain so post-end records are not proposed again. Denial/`400`/`409` clears the grant but preserves the journal; transient failures retry.

Agent verification: **185 unit tests**, workspace typecheck, lint, SQL statement parsing, extension build and isolated production webpack build passed. The updated `monitoring-ingest` rollback fixture passed in disposable PGlite PostgreSQL, including teacher/enrolled-peer denial, enrollment removal after registration, in-progress denial, hash-only registration, browser-role denial, active-bearer substitution, cross-attempt and post-end rejection, deduplication, late overflow-only upload, unchanged contact/gaps/completion/final answers, grant expiry and the 24-hour boundary. Pairing, attempt-start and answer-finalization rollback fixtures also passed during this increment.

Five focused Chrome checks passed across the isolated runs. The after-end test supplies a synthetic grant through the setup-page bridge and checks the separate bearer, exact acknowledgement, drain and no recovery heartbeat. It does not exercise the recovery button's authenticated registration against hosted Supabase. No hosted migration, personal-profile change, student Start/list action, commit or push. Task 3 remains unchecked pending hosted recovery and the remaining browser gates.

Hosted follow-up: the user confirmed the read-only preflight returned the expected 007 present / 008–010 absent state, then independently applied migrations `202611190008`, `202611190009` and `202611190010` in order and reported each successful. The user reported **PASS** for the complete `tests/db/monitoring-ingest.sql` rollback fixture on the development project. These are user-reported SQL Editor results, not agent-run hosted checks. Integrated hosted Chrome registration/upload and the other Stage 3 gates remain unverified; Task 3 remains unchecked.

Hosted recovery retry setup (2026-11-29): the user confirmed the test Chrome extension was enabled and the development SQL Editor was ready. They reported the expected read-only preflight counts (two verified synthetic accounts, one previous fixture attempt, and no collisions for the new fixture IDs), then **PASS: fresh 60-minute recovery fixture created**. The committed synthetic class/activity/version use IDs `a0420000-0000-4000-8000-000000000011`, `a0420000-0000-4000-8000-000000000021` and `a0420000-0000-4000-8000-000000000031`; the previous `a041` fixture was not modified. The new fixture needs scoped cleanup after testing. Agent HTTP verification returned 200 for the local login page. Pairing/start, offline buffering and actual after-end recovery for this retry are not yet confirmed.

Retry start checkpoint: the user reported **PASS** for the guarded `a042` start transaction and confirmed the setup page's **Last contact confirmed: attempt connected** message after selecting Check extension. This confirms the user-observed start/contact checkpoint, not focus coverage or recovery. Offline buffering, ending and after-end upload remain pending.

Retry buffering checkpoint: the user reported **0** queued observations for the `a042` activity after the requested offline focus exercise. Buffering is not a pass; no conclusion about the cause or recovery correctness is established. The next step is to inspect extension state without ending the attempt or clearing the journal.

Retry server diagnosis (user-provided SQL result): the `a042` attempt was `timed_out`, with deadline `2026-11-28T20:06:15.162347Z`, monitoring end `2026-11-28T20:07:00.026984Z`, and last contact `2026-11-28T19:07:12.531190Z`. At server time `2026-11-28T20:19:55.709568Z`, both stored observations and `received_after_end` counts were zero. The user confirmed the extension was disabled and internet reconnected before this query. This retry has not verified buffering or recovery; the result does not establish why contact stopped or why observations were absent. Inspect retained local journal state before creating another fixture.

Retry local diagnosis: after re-enabling Tori, the user reported `journalExists: false`, `activityId: null`, `totalQueued: 0`, `overflowNotices: 0`, and `lastRecordedAt: null` from the read-only local-storage summary. No recoverable journal was present at that check. This does not establish whether it was never created or was subsequently cleared; verify the installed extension build before another timed fixture.

Installed-code marker check: the user reported the expected public extension ID, version `0.1.0`, and all four markers present (focus observation, minimize fix, delivery acknowledgements and recovery offers). This rules out absence of those packaged code markers, not runtime failures or a stale revision sharing the same version. Recovery remains unverified.

The user was unsure whether a journal-clearing navigation/action occurred after connection and reported no Errors button on the extension card. Agent reran `focus-chrome.test.ts`, `extension-pairing.test.ts` and `event-queue.test.ts`: **49 tests passed across three files**. These unit results do not explain the missing hosted journal or establish a browser pass. The next controlled run must confirm journal creation immediately after active contact, before the offline exercise, with no intervening logout/login/Forget actions.

Controlled `a043` run: the user reported PASS for creation of a fresh 60-minute synthetic fixture (class/activity/version IDs use prefix `a043`, with the same suffixes as the earlier fixtures), then PASS for the guarded start transaction and **attempt connected**. Their immediate service-worker summary showed `bindingExists: true`, `activeAttemptPresent: true`, credential expiry `2026-11-28T20:43:22.076766Z`, `journalExists: true`, the expected `a043` activity, and zero queued observations while online. This confirms user-observed journal creation for this run; zero queued online does not establish event receipt or offline buffering. The new fixture also needs scoped cleanup. Offline buffering and recovery remain pending.

Controlled `a043` offline checkpoint: the user provided a service-worker summary at `2026-11-28T20:30:50.140Z` showing the journal present and **five queued observations**, with credential expiry still in the future (`20:43:22.076766Z`). The reported events were a return at `20:30:16.852Z`, departure at `20:30:36.433Z`, warning attempts at `20:30:36.433Z` and `20:30:36.561Z`, and a critical at `20:30:41.180Z`. This is user-reported evidence of local buffering, not hosted receipt or recovery; extension-disabled/reconnected state must be confirmed before ending the attempt and attempting recovery.

Controlled `a043` end checkpoint: the user reported successful guarded submission with state `submitted`, deadline `2026-11-28T21:28:22.064569Z`, monitoring end `2026-11-28T20:32:30.313040Z`, last contact `2026-11-28T20:29:56.557109Z`, **four stored observations** and **zero received_after_end**. These are the pre-recovery comparison values. All five reported queued event timestamps precede the effective end. Actual recovery registration/upload and preservation of the baseline contact/state/deadline/end still need verification.

Controlled `a043` hosted recovery: after enabling the extension, reloading only the setup webpage and selecting Recover queued events, the user reported **Recovery queued in Chrome. This does not change your submission.** Their subsequent scoped SQL result showed **13 stored observations, nine received_after_end**, with state `submitted`, deadline, monitoring end and last contact exactly unchanged from the baseline above. This is user-reported evidence of actual authenticated setup-button registration and hosted after-end upload for this attempt. The earlier five-event journal snapshot was not a final pre-disable count; the cause/content of the additional four recovered observations has not been inspected. Local acknowledgement/drain and a stable follow-up server count remain to be checked before closing this checkpoint. Other Stage 3 gates and fixture cleanup remain pending; Tasks 1–3 stay unchecked.

Controlled `a043` recovery completion: the user confirmed the follow-up SQL still returned **13 total / nine received_after_end**, with unchanged state/deadline/end/contact. Their final service-worker summary reported **zero eligible events queued, zero excluded post-end events, and no recovery grant present**. The authenticated hosted recovery happy path, local queue drain and grant removal passed this controlled user-run checkpoint. The additional four recovered records were not individually inspected, and a stable count is not a separate lost-ack/deduplication stress test. Synthetic `a041`, `a042` and `a043` fixture cleanup remains pending. No plan checkbox is advanced: the other required Stage 3 browser/negative/overflow gates remain open.

Hosted fixture cleanup (user-confirmed): preflight returned all three expected synthetic class owners, no unrelated activities/members, one attempt per class and zero active attempts. After receiving the guarded class-scoped cleanup transaction, the user reported **zero remaining test classes, activities and attempts** for `a041`, `a042` and `a043`. The supplied transaction preserves auth accounts/profiles and relies on migration-defined cascades for related test data; dependent-table counts and account/profile preservation were not independently queried. The requested Chrome Forget pairing action was not separately confirmed. Remaining monitoring/browser gates are unchanged.

## Stage 3 Task 4 — gated quiz player (2026-11-29, partial)

User approved building Task 4 before the remaining monitoring gates, without exposing real Student Start/list actions. Added canonical activity/readiness/player and attempt-receipt routes, all refused while `studentPlayerEnabled = false`; the class list and every player Server Action honor the same server-only constant. No URL/environment bypass, new elevated client, hosted write, commit or push.

The player reuses the existing atomic reservation/finalization services and house quiz answer controls for all six types. It keeps the same document/tab through readiness and start/resume, asks for active extension contact, serializes autosave/refresh/submit, persists scoped local drafts, preserves newer edits during a save, resolves stale-copy conflicts explicitly, checks server time rather than client-submitting on countdown zero, and supports untimed stop and separate timed late-draft review. Owl state, contact interruption, completion and hidden grades stay separate. Existing teacher grade preparation/review/release remains unchanged. See [player contract](exam-player.md) and [ADR 0008](adr/0008-gated-quiz-player.md).

New migration `202611290001_quiz_player.sql` is **not applied to hosted development**. It adds narrowly authorized Student summary/attempt projections without widening direct version RLS, durable `answer_revision` including empty saves, exact immediately preceding lost-ack retry handling, validated/deduplicated late drafts, and correct multi-row matching validation. The shared late-save parser now accepts revision zero. The updated answer-finalization rollback fixture distinguishes exact retry from stale changed content.

Agent verification: workspace typechecks, lint (zero errors; one existing unused-variable warning in unrelated `setup-preview/app.js`), SQL statement parsing, extension build and an isolated production webpack build passed. Disposable PGlite PostgreSQL passed quiz-player, pairing, attempt-start, answer-finalization, monitoring-ingest and grading-release rollback fixtures. Two installed-Chrome/synthetic-service player checks passed (six controls/save/refresh/resume/submit; offline failure/expiry/separate draft recovery), plus the existing installed-Chrome pairing check and unauthenticated builder guard. Three authenticated builder cases were skipped because no test identities were configured. A desktop player screenshot was inspected; a 768px overflow check passed. Final unit count and documentation checks are recorded below. These are not hosted player evidence.

Task 4 remains unchecked: the new migration/rollback fixture need user-confirmed hosted verification, and the full authenticated teacher-create → student-take → teacher-review/release → student-grade journey, retake/untimed/blank cases and remaining monitoring/browser gates still need integrated checks. No 30-student capacity claim.

Final Task 4 agent rerun: **208 unit tests passed across 28 files**. Final workspace typecheck, lint (same unrelated warning), SQL parsing, the updated disposable quiz-player fixture, both installed-Chrome player checks and the isolated production webpack build passed. Repeated refresh/save requests are coalesced; regression tests cover slow requests, stale-copy resolution requiring fresh server data, logout/unmount replies, answer-set limits, blanks and untimed stop. All **114 local link targets** in the changed guidance/docs resolved (anchors not validated); the modified Mermaid sequence was reviewed manually, not rendered by diagram tooling. The production build used a temporary source copy without copying `.env.local` or touching the running dev server's build directory. Final local login HTTP check returned 200; the dev server was left running.

## Stage 3 Task 2 — actual Chrome notification denial (2026-11-30)

The user requested localhost/testing. Agent started `npm.cmd run dev --workspace
@tori/web` and verified `/login` returned HTTP 200. The user confirmed the isolated
manual test window was ready, then reported its site Notifications control was
locked at “Allowed by extension”; that manual settings attempt is **not checked**,
not a denial pass. Windows settings were not changed by the agent.

With explicit user approval, added `--notification-denied-check` to the existing
manual harness. It seeds only a fresh disposable profile's Chromium extension
notifier preference, keeps the production bundle/manifest unchanged, and uses the
existing native minimize/restore case with no API mock or worker debugger.
Agent-run **Chrome/158.0.8127.88 passed**: persisted warning `attempted` then
`denied`, one departure, one critical at 5,010 ms, one return at 6,029 ms,
zero unknown intervals, duplicate criticals or dropped records. The check exited
successfully after closing its Chrome and deleting its temporary profile. This
verifies real Chrome API denial under controlled profile configuration, not a
manually denied prompt or a hosted exam.

Extension build, all **208 unit tests across 28 files** (including 25 focused
focus/adapter tests), workspace typechecks, lint (zero errors; the existing
unrelated `setup-preview/app.js` warning), natural-idle `--smoke` and headed
`--minimize-check` harness regressions passed. The normal-profile regression
returned `accepted`, distinct from the denial case. Task 2 stays unchecked; this
closes the actual-denial browser case only, not all physical/sleep evidence or
the remaining integrated monitoring/player gates. No hosted writes, player-gate
change, commit or push. All 56 local Markdown link targets in the changed guidance/
docs resolved (anchors not checked); no diagrams changed. The user confirmed
closing the earlier manual test window, and its
harness exited successfully through the temporary-profile cleanup path.

After testing, the user requested stopping localhost. Agent terminated the
Next.js listener and verified port 3000 had no listener; the dev command exited.

### Hosted player verification approved; sign-in blocked (2026-11-30)

The user requested restarting localhost and explicitly approved the hosted
quiz-player migration and integrated teacher/student tests. Agent restarted the
dev server and confirmed `/login` HTTP 200; SQL statement parsing passed for all
repository migrations/fixtures. Chrome browser automation connected, but the
Supabase dashboard was signed out. The user-login handoff timed out and a fresh
snapshot still showed sign-in. No development project/schema was confirmed,
migration applied, fixture run or hosted data changed. Migration and integrated
results remain pending. The player gate is still closed; local-only integrated
test access needs agreement before dependent browser tests. Localhost is running.

Hosted player preflight (user-run): the user chose to run SQL themselves and
confirmed the read-only result matched `false | false | false | true | 0`:
no `attempts.answer_revision`, no player list/read projections, monitoring recovery
registration present, and zero `a044` synthetic auth-user collisions. These are
user-confirmed checks on their selected development project, not agent dashboard
verification or a complete prerequisite-schema check. Migration application and
rollback fixtures remain pending.

Hosted player migration (user-run): the user reported **migration passed** after
running the complete `202611290001_quiz_player.sql` in the development SQL Editor.
Treat this migration as applied; do not reapply it. The quiz-player rollback
fixture, compatibility fixtures and integrated teacher/student journey remain
pending. The application player gate remains closed.

Hosted quiz-player rollback fixture (user-run): the user reported **passed** for
the complete `tests/db/quiz-player.sql` after the migration. This confirms their
reported hosted SQL-role projection/isolation/save-revision/late-draft checkpoint,
not authenticated website/Chrome integration. Pairing, attempt-start,
answer-finalization, monitoring-ingest and grading-release compatibility reruns
remain pending. Task 4 remains unchecked and the player gate remains closed.

Hosted compatibility reruns (user-run): the user supplied successful void assertion
outputs for `pairing.sql` (`assert_pairing`), `attempt-start.sql` (`assert_attempt`),
`answer-finalization.sql` and `grading-release.sql` (`assert_final`), plus explicit
`PASS: monitoring ingestion, overflow, gaps, renewal and after-end recovery` for
`monitoring-ingest.sql`. No errors were reported for the requested whole-file
rollback runs. Record all five as user-confirmed hosted compatibility passes,
not agent-executed checks or authenticated browser evidence. The integrated
teacher/student journey and remaining monitoring gates are still pending;
Task 4 stays unchecked and the player remains disabled.

### Controlled authenticated localhost player journey (2026-11-30, partial)

User explicitly approved temporary local gate activation with synthetic accounts,
restoration after testing, and no commit/push/deployment. Agent used the real
Chrome browser through the authenticated localhost app and hosted development;
the user privately performed each teacher/student sign-in. No passwords, keys,
enrollment codes or auth storage were read or written to source.

Synthetic fixture created through teacher UI: class
`335930ae-abfa-45e6-94eb-76125265a4c1`, title
`Synthetic player integration 2026-11-30`; six-type published quiz
`be0bbe0b-fe60-4767-8476-83d01bdf6f55`, 60 minutes, three allowed attempts.
The synthetic student joined through the class-code form. Initial player start
failed readiness with “Check extension setup and pair again from Tori.”
After rebuilding the extension, the user reloaded Tori and the agent reloaded the
page; start then succeeded. This is consistent with stale loaded extension code,
not proof of the original failure's cause.

Agent-observed hosted browser passes:

- Canonical activity page paired and started in the same tab/document; active
  monitoring contact was confirmed. All six answer types autosaved.
- Attempt `8cbd4daf-498c-48ac-8ba0-95254eaa76a7` refreshed/resumed as attempt 1,
  preserving all six server-saved answers, the attempt ID and the decreasing timer.
- Submit produced Submitted / Tori asleep, disabled every answer control and
  removed Submit. The attempt route redirected to the correct ended receipt.
- Student released-grade page showed no scores before release. Teacher review
  displayed all saved answers and five correct objective grades; long text stayed
  pending, with release disabled. Teacher confirmed its point, released the grade,
  and the student then saw **6.00 / 6.00**.
- Student accessing the teacher quiz route redirected to `/student`; teacher
  accessing the student attempt route redirected to `/teacher`. These do not
  establish peer/other-teacher isolation or the complete monitoring negative suite.
- Blank retake `6201e82d-7ab0-4bb3-bd38-1cc3d2c3e279` started as attempt 2 with
  a different ID and no carried answers, then submitted blank successfully.
  Student still saw the previously released 6/6. This retake has not yet been
  prepared/manually finalized/released; lower-finalized-retake highest-score
  verification remains pending.
- Untimed quiz `b6e260c4-16e3-4112-afdf-d617bb76f1e7`, attempt
  `b4b4ea57-ddfa-4926-8568-096ac17845f0`, showed Untimed and a stop confirmation
  explaining incomplete status/attempt consumption. Confirm stop ended monitoring,
  showed Stopped — incomplete, and exhausted its one allowed attempt.

Offline deadline case **failed**: one-minute quiz
`921480bc-d6b9-4d66-88e7-bd446d0a223b`, attempt
`b04ee584-1958-49da-85ac-62b0d622b005`, saved True online with 58 seconds remaining.
The user approved a physical internet disconnect, then reported they disconnected
but **did not select False before Login appeared**. Agent observed
`/login?notice=verify` / “Verify your email before continuing” and zero website
attempt-draft keys. No unsaved edit was confirmed, so this is **not evidence of
draft loss**, late-draft recovery or successful deadline handling. Inspect hosted
attempt/final-answer state separately; no final server state is asserted here.

Source diagnosis: `requireActor` redirects auth errors, missing users and
unverified users to the same verify notice. Player actions invoke it outside
their try/catch; periodic refresh can therefore navigate away on an auth outage.
Login mounts account cleanup, which clears local attempt drafts and extension
pairing/journal. This is a potential draft-loss path, not demonstrated loss in
this run. Proposed narrow fix: handle auth failures inside each player action's
existing error boundary, without weakening authorization or changing global auth.
Implementation needs user direction before continuing.

Agent restored `studentPlayerEnabled = false` immediately after the blocker.
Synthetic class, three quizzes and four attempts remain for diagnosis/further
testing; no cleanup, commit, push or deployment occurred. Localhost remains
running. Task 4 and monitoring Tasks 1–3 remain unchecked.

### Player auth-outage fix and hosted offline retry (2026-11-30)

User approved the narrow fix and retest. Moved `requireActor("student")` inside
each of the four player actions' existing try/catch blocks. Authentication,
verified role checks and database authorization remain mandatory; rejected auth
never calls attempt services. The mounted player receives its existing generic
error instead of following a Login redirect. Global page guards, explicit logout
and shared-device cleanup are unchanged; manual offline navigation is not covered
by this fix.

Added `tests/unit/player-actions.test.ts`: two auth/unreachable/redirect cases
failed before editing the actions; afterward all three new tests passed,
including successful delegation. Final verification with the gate restored:
**211 unit tests across 29 files**, workspace typechecks, lint (same unrelated
`setup-preview/app.js` warning), three installed-Chrome synthetic-service
regressions (pairing and both player cases), and an isolated production webpack
build passed. The production build used a temporary source copy, copied no
environment files, and did not touch the running dev server's build directory.

Agent completed teacher preparation of blank retake 2: five objective zeros,
manual long-text grade explicitly confirmed at zero, then released **0/6**.
Teacher highest finalized result and the student released-score page both
remained **6/6 from attempt 1**.

Teacher UI copied the ended one-minute quiz to a fresh published activity,
`84e139fe-c4a1-443c-9f07-06b0ac6709b4` (`Synthetic offline deadline retry`).
With user-approved temporary local gate activation, the student started attempt
`69e4aec1-a782-49c5-bcc2-75ff056d9acd` and saved True online with 58 seconds
remaining. The user confirmed **Works** for physically disconnecting, selecting
False before expiry and keeping the same page open without a Login redirect.
After reconnecting, the agent observed Time ended / Tori asleep, locked answer
controls, local False at revision 1, and submitted server answers `{"q1":true}`.
The explicit recovered-draft action then reported successful separate recovery;
the website draft key was removed only after acknowledgement, and a subsequent
status refresh still showed submitted True separately from recovered False.
This is real authenticated hosted browser evidence, not the synthetic e2e fixture.
The auxiliary untimed/deadline quiz point values observed in the UI were 0.45
and 0.52 respectively; these cases tested lifecycle behavior, not an asserted
one-point grade. Their published contexts were not changed after starting.

Agent restored `studentPlayerEnabled = false` again before final verification.
The existing setup-page Recover queued events control for the retry returned
**Recovery queued in Chrome. This does not change your submission.** This
confirms recovery registration/activation, not monitoring delivery or queue drain.
Added read-only `tests/db/hosted-player-readback.sql` to assert the scoped retry's
timeout, unchanged saved/submitted True, exactly one separate False draft and
zero active attempts in this synthetic class; it also returns aggregate
monitoring/after-end counts. User execution and results are pending. Do not infer
unchanged contact from this run; no pre-recovery SQL contact baseline was captured.

Synthetic class now has four UI-created activities and five started attempts
by the actions observed in this session; hosted count/cleanup is pending. Keep
synthetic auth accounts/profiles. No commit, push, deployment or new migration.
Remaining authenticated monitoring negatives/overflow/other required gates
still prevent checking Tasks 1–4 or enabling shipped Student entry.

Final handoff checks: SQL statement parsing (including the new read-only
checkpoint), targeted whitespace checks and all 41 local links in this follow-up's
four changed docs passed (anchors not checked; no diagrams changed). The agent
closed its Tori browser tab without logging out/forgetting the pending monitoring
recovery state. Localhost remains running; the source gate is confirmed false.

Hosted offline retry readback (user-run): the user supplied the checkpoint's
**PASS** result, state `timed_out`, saved/submitted `q1 = true`, exactly one
recovered draft containing False, and **zero active test attempts**. This confirms
the reported hosted answer-preservation/separate-draft checkpoint. The same row
returned **five stored monitoring observations / zero received_after_end** for
the retry attempt. Those counts do not verify monitoring after-end upload or
queue drain for this attempt; the earlier setup-button “Recovery queued” message
must not be treated as delivery proof. No pre-recovery contact baseline or final
extension journal/grant summary was captured. The prior controlled `a043` hosted
monitoring recovery happy path remains separate evidence. Fixture cleanup is
still pending; keep the player gate closed.

Cleanup preparation (user-approved): the user explicitly requested guarded
cleanup SQL, to run themselves. Added `tests/db/hosted-player-cleanup.sql`, a
committing transaction scoped to this session's exact synthetic class, four quiz
IDs and five ended attempt IDs. It checks postgres role, class title/teacher
email/role, student UUID/email/role, the sole expected membership and absence of
extra quizzes/attempts or active sessions before deleting only the class.
Postconditions check fixture/dependent removal and both auth accounts/profiles
before commit. The older `hosted-browser-cleanup.sql` deletes accounts and must
not be substituted.

Agent validation: SQL statement parsing passed. Disposable PGlite PostgreSQL
with repository migrations (excluding the scheduler-only deadline-job migration)
and a bounded synthetic seed exercised the real cleanup body. An initial
variable/table-name ambiguity was caught and corrected before handoff. The
corrected script rejected wrong teacher, extra quiz, extra member and active
attempt cases while preserving all five attempts. Its success path removed the
class/dependent answers, final/recovered drafts, sessions and observation, while
preserving all three seeded accounts/profiles and an unrelated class.
No dependency was added; the existing temporary PGlite installation was reused.
These are agent-run disposable checks, not hosted deletion evidence.
Hosted cleanup and Chrome Forget pairing remain pending. Localhost is running
and the player gate remains false.

Cleanup completion (user-confirmed): the user reported **SQL Passed; Forget
pairing Done** for the complete guarded player cleanup and Chrome popup action.
Record the hosted cleanup's successful guards/postconditions as user-confirmed:
the scoped synthetic class/activities/attempts were removed and both auth
accounts/profiles preserved. The agent did not independently query hosted
dependent-table counts or inspect Chrome storage afterward. This cleanup does
not establish monitoring after-end receipt/drain for the retry (its recorded
readback was five observations / zero after-end). Localhost remains running;
the player gate remains false and Tasks 1–4 remain unchecked.

### Player entry enabled for testing deployment (2026-11-30, user-directed)

The user stated they must deploy Tori today and that the release is only for
testing requirements, not full capability, so they explicitly directed enabling
Student entry before the remaining monitoring gates. `studentPlayerEnabled` in
`apps/web/src/server/attempts/player-gate.ts` is now `true`. This is a deliberate
early enablement exception: it does **not** mark Task 4 or monitoring Tasks 1–3
complete, does not add start/negative, overflow or renewal evidence, and does not
support a 30-student capacity claim.

The existing player regression was updated: it now asserts the gate is open and
that all four player actions reach Student authentication instead of returning
the disabled message. Both player unit files passed (4 tests). No schema,
authorization, scoring or monitoring behavior changed; the database checks for
verified identity, role, enrollment, publication, deadlines and attempt allowance
are unchanged. Re-closing the gate is a one-line code change if directed.

Documentation status in AGENTS.md, architecture, api-contracts, data-model,
development, monitoring-protocol, exam-player, ADR 0008 and this handoff was
updated to say enabled-for-testing while the remaining gates stay open. No
commit, push, deployment or migration was performed by the agent.


### Deployable extension origin (2026-11-30)

`Student Start` requires extension readiness; the extension previously hard-coded
`http://127.0.0.1:3000`, so a deployed site could not pair or start. The extension
build now accepts `TORI_EXTENSION_ORIGIN` (bare http/https origin, default
localhost). It injects the origin into the bundled content/background scripts and
rewrites only the generated `dist/manifest.json` host permission/content-script
match; the source manifest stays stable and the public unpacked ID is unchanged.

First build attempt exposed that the script copied the source manifest after
mutating the object, so the override silently did nothing; fixed by writing the
generated manifest. A disposable check built with `https://tori.example.app` and
confirmed the deployed origin in `content.js`, `background.js` and
`dist/manifest.json`, then rebuilt the default localhost artifact. Repeated
typecheck, **211 unit tests / 29 files**, `quiz-player` plus `extension-pairing`
installed-Chrome tests, lint (same unrelated warning) and the webpack production
build passed. No hosted write, commit, push or deployment.

Deployment still needs the host's private environment variables, Supabase Auth
redirect allow-list entry and a rebuild of the extension for the final domain.

### Testing-deployment commit and push (2026-11-30)

With explicit user approval, committed the uncommitted player/monitoring work and
pushed commit `8842b2e` to `origin/monitoring`. Excluded the unrelated modified
`apps/web/src/app/login/page.tsx`, the untracked `setup-preview/` work and
`welcome-site/.openai/`. A staged-content scan found no service-role/JWT secret
(only the documentation line naming `SUPABASE_SERVICE_ROLE_KEY`); `.env*` files
remain ignored. The default (localhost) extension build and the plain Turbopack
`next build` both passed; the webpack build had already passed.

Vercel import is the remaining deployment step: Root Directory `apps/web`,
framework Next.js, include files outside the root for the monorepo, and the
environment variables plus Supabase Auth redirect allow-list documented in
[development](development.md#testing-deployment-2026-11-30). `TORI_ORIGIN` and
the extension's `TORI_EXTENSION_ORIGIN` must match the final Vercel origin.
Deployment, its smoke test and the Tasks 1-4 gates remain unverified.

Local UI login setup follow-up (2026-11-25): the user's sign-in attempt returned notice=setup because the isolated main worktree lacked apps/web/.env.local. Copied only the existing public Supabase URL and publishable-key settings into that ignored file without displaying values, then restarted localhost on port 3001; Next confirmed .env.local loaded. User confirmation of successful account login after this setup fix remains pending. No elevated key was copied, and no credentials were committed.

Merge-fix verification (2026-11-30): `origin/monitoring` was merged into local `main`, resolving conflicts in `globals.css`, `login/page.tsx` and this file while retaining both branches' work, and `ExtensionAccount` plus `data-tori-logout` were restored in the new student and teacher layouts. Agent checks passed: typecheck, lint, webpack web build, extension build and 211 unit tests. The user confirmed check 1 (student to student: probe drafts cleared, unrelated storage kept, extension unpaired), check 2 (student to teacher: unpaired, no drafts, none restored) and that logout during a throttled in-flight save showed no leave-site prompt. The post-logout draft count and post-login no-restore observation in check 3 were not separately confirmed. The merge commit is local only and not pushed; monitoring gates remain unverified.

Post-merge UI fixes (2026-11-30): teacher grade review now projects late recovered drafts through the owner-authorized `review_attempt` RPC and labels them separately from the frozen submitted answer; it does not replace answers or automatically change points. The Student Extension Setup page now matches the dashboard shell, appears in student navigation, keeps pairing/recovery feedback visible and moves fixture IDs under advanced testing options. All 211 unit tests, workspace typecheck, lint (one pre-existing generated welcome warning), SQL statement parsing, the webpack production build and extension build passed. The current-main server was opened on isolated port 3001 and the teacher review route used the latest sidebar shell; its quizzes had no submitted attempts, so no recovered panel was available. Migration `202611300001_teacher_recovered_drafts.sql`, its rollback fixture, a recovered-panel visual check and authenticated Student Extension Setup check remain pending; no hosted write was performed. Port 3000 belongs to the stale other checkout and must not be used for this review. The fixes and this handoff were committed locally as `a8eec37`; nothing was pushed.
