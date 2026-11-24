# Next-chat handoff

Updated: 2026-11-24 (Asia/Singapore). User reprioritized the next work to Chrome-extension and Google Forms monitoring before further built-in-exam UI polish.

Work in the original Tori checkout on **built-in-exams**, without another worktree. Preserve all uncommitted/unpushed work and the unrelated untracked `welcome-site/.openai/` folder. Never print `apps/web/.env.local` values.

P01 Tasks 1, 3 and 4 are checked; Task 2 remains unchecked because emailed recovery still opens Login. The user authorized continuing P02 with that issue pending.

P02 Tasks 1–2 are checked. Task 2 now saves/reloads incomplete private drafts, offers selectable previews for six types, atomically publishes public/private snapshots, enforces revisions and the first-start freeze marker, copies fresh drafts and closes activities. No starts, attempt engine or extension bypass exist. The student class page deliberately remains “No exams yet”; student-facing published activities and starts must not be introduced as an unmonitored bypass.

Next priority: begin the monitoring foundation in P03 Tasks 1–3 (authenticated extension pairing, departure observation, durable delivery/recovery). Then continue with P04 Google Forms Tasks 1–4: authorization/setup validation, baseline/preflight, stop-and-verify retry flow, and teacher/student Forms session/report UI. P04 depends on the Stage 3 monitoring foundation, so do not begin Forms activity starts before pairing, event ingestion, and recovery are usable. P03 Task 4 (the built-in quiz player) may remain deferred until the Forms monitoring flow is established; resume P02 Task 3 / P03 Task 4 afterward for monitored built-in exam starts. This is a sequencing change, not removal of the built-in-exam feature.

Read AGENTS.md, docs/documentation-guide.md, approved design, docs/implementation-progress.md, the P03 and P04 plans, and the relevant existing ADRs before continuing. Apply brainstorming, then write/approve a revised execution plan for the reordered work; apply executing-plans and TDD afterward. The ignored plan ledger retains execution rulings/evidence.

Hosted quiz migrations applied through SQL Editor: 202611190003_quizzes.sql, 20261123195825_quiz_validation.sql, 20261123200136_quiz_conflicts.sql. Use hosted Supabase; no Docker. Revision conflicts must use PT409, never a custom 40001 (PostgREST 14 retries that indefinitely). Starts must lock class then activity, reserve a published version and set first_started_at atomically. Existing attempts must resume after activity closure. Task 3 also needs the active-attempt student-removal guard. Real starts require Stage 3 readiness; local-only fake readiness must never become a production bypass. For Forms, keep Google OAuth credentials, respondent email/response IDs, and verification logic server-side; a Forms API failure or lack of response is not evidence of non-submission.

Verification: 63 unit tests; typecheck/lint/SQL syntax; production webpack build; full Chrome suite 9/9; rollback-safe tests/db/quiz-publication.sql; five concurrent HTTP publications gave one version/four HTTP 409 conflicts. All synthetic hosted browser/concurrency users and their class were removed, with remaining count zero. Local test safety guards are unchanged. No measured capacity claim is established.

User confirmed editor opening, could not confirm preview retention and requested selectable multiple-choice options. Agent Chrome checks verify updated previews/retention, but user confirmation is still pending. Ask through a short Works/Fails checklist when needed; record only their confirmed results.

Servers used: stale production server on port 3000; updated dev server was on 3001 (exec 70538). Recheck before giving a URL; restart the verified Tori process or run the manifest scripts as needed. Do not kill an unidentified process. On this Windows environment, localhost tests and Next build output needed sandbox escalation. Credentials and generated fixtures remain ignored; do not commit them. See docs/development.md for guarded hosted fixture preparation and cleanup.
