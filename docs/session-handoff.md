# Next-chat handoff

Updated: 2026-11-24 (Asia/Singapore). Resume P02 Task 3.

Work in the original Tori checkout on **built-in-exams**, without another worktree. Preserve all uncommitted/unpushed work and the unrelated untracked `welcome-site/.openai/` folder. Never print `apps/web/.env.local` values.

P01 Tasks 1, 3 and 4 are checked; Task 2 remains unchecked because emailed recovery still opens Login. The user authorized continuing P02 with that issue pending.

P02 Tasks 1–2 are checked. Task 2 now saves/reloads incomplete private drafts, offers selectable previews for six types, atomically publishes public/private snapshots, enforces revisions and the first-start freeze marker, copies fresh drafts and closes activities. No starts, attempt engine or extension bypass exist.

Read AGENTS.md, docs/documentation-guide.md, approved design, docs/implementation-progress.md, docs/adr/0003-quiz-publication.md and the P02 plan before continuing. Apply executing-plans and TDD. The ignored plan ledger retains execution rulings/evidence.

Hosted quiz migrations applied through SQL Editor: 202611190003_quizzes.sql, 20261123195825_quiz_validation.sql, 20261123200136_quiz_conflicts.sql. Use hosted Supabase; no Docker. Revision conflicts must use PT409, never a custom 40001 (PostgREST 14 retries that indefinitely). Starts must lock class then activity, reserve a published version and set first_started_at atomically. Existing attempts must resume after activity closure. Task 3 also needs the active-attempt student-removal guard. Real starts require Stage 3 readiness; local-only fake readiness must never become a production bypass.

Verification: 63 unit tests; typecheck/lint/SQL syntax; production webpack build; full Chrome suite 9/9; rollback-safe tests/db/quiz-publication.sql; five concurrent HTTP publications gave one version/four HTTP 409 conflicts. All synthetic hosted browser/concurrency users and their class were removed, with remaining count zero. Local test safety guards are unchanged. No measured capacity claim is established.

User confirmed editor opening, could not confirm preview retention and requested selectable multiple-choice options. Agent Chrome checks verify updated previews/retention, but user confirmation is still pending. Ask through a short Works/Fails checklist when needed; record only their confirmed results.

Servers used: stale production server on port 3000; updated dev server was on 3001 (exec 70538). Recheck before giving a URL; restart the verified Tori process or run the manifest scripts as needed. Do not kill an unidentified process. On this Windows environment, localhost tests and Next build output needed sandbox escalation. Credentials and generated fixtures remain ignored; do not commit them. See docs/development.md for guarded hosted fixture preparation and cleanup.
