# Implementation progress

Updated: 2026-11-24. Active checkout: original Tori folder, branch built-in-exams.

| Stage | Status |
| --- | --- |
| 1. Foundation | Tasks 1, 3 and 4 checked. Task 2 remains open: password recovery fails after email delivery. |
| 2. Built-in exams | Tasks 1–3 checked. Authoring/publication and atomic attempt reservation verified; Tasks 4–5 remain pending. |
| 3–5 | Not started. |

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
