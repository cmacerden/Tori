# Next-chat handoff

Updated: 2026-11-24 (Asia/Singapore). Continue the original implementation order: finish built-in exams before Chrome monitoring and Google Forms.

Work in the original Tori checkout on **built-in-exams**, without another worktree: `C:\Users\Maxenne Acerden\Documents\Maxenne Files\xenne\college\3RD YR\1ST SEM\SIA\Tori`. Do not resume from the older `feat/tori-foundation` worktree under `.codex/worktrees`; its P02 plan predates Task 2 completion. Preserve the unrelated untracked `welcome-site/.openai/` folder. Never print `apps/web/.env.local` values.

P01 Tasks 1, 3 and 4 are checked; Task 2 remains unchecked because emailed recovery still opens Login. The user authorized continuing P02 with that issue pending.

P02 Tasks 1–2 are checked. Task 2 now saves/reloads incomplete private drafts, offers selectable previews for six types, atomically publishes public/private snapshots, enforces revisions and the first-start freeze marker, copies fresh drafts and closes activities. Task 3's database reservation engine exists, but no production readiness issuer, student start action or quiz player exists. The student class page deliberately remains “No exams yet”; student-facing published activities and starts must not be introduced as an unmonitored bypass.

Next priority: finish P02 Task 3's 10-way concurrent starts and start/publication race checks, then continue P02 Tasks 4–5, P03 Chrome monitoring and P04 Google Forms in the original stage order. The Task 3 migration and rollback-only hosted start/RLS check passed, but the checkbox remains open. Real student starts must remain unavailable until Stage 3 extension readiness is implemented; no local test fixture may bypass that guard in production.

Read AGENTS.md, docs/documentation-guide.md, approved design, docs/implementation-progress.md, the P02 plan and relevant existing ADRs before continuing. Resume the existing P02 execution plan with executing-plans and TDD. The ignored plan ledger retains execution rulings/evidence.

Hosted quiz migrations applied through SQL Editor: 202611190003_quizzes.sql, 202611190004_attempts_and_pairing.sql, 20261123195825_quiz_validation.sql, 20261123200136_quiz_conflicts.sql. Use hosted Supabase; no Docker. Revision conflicts must use PT409, never a custom 40001 (PostgREST 14 retries that indefinitely). Starts lock class then activity, reserve a published version and set first_started_at atomically. Existing attempts resume after activity closure. The active-attempt student-removal guard passed the hosted rollback check. Real starts require Stage 3 readiness; local-only fake readiness must never become a production bypass. For Forms, keep Google OAuth credentials, respondent email/response IDs, and verification logic server-side; a Forms API failure or lack of response is not evidence of non-submission.

Supabase Private SQL snippets saved during Task 3: `P02 Task 3 preflight schema review`, `P02 Task 3 migration - atomic attempts and pairing`, and `P02 Task 3 rollback attempt checks`. The corrected migration uses `server_now`; the rollback fixture uses stable `now()` timestamps and checks the freeze marker outside the student role. The rollback check passed and left the original one activity and one version.

Verification: 65 unit tests; typecheck/lint/SQL syntax; production webpack build; full Task 2 Chrome suite 9/9; rollback-safe `tests/db/quiz-publication.sql` and `tests/db/attempt-start.sql`; five concurrent HTTP publications gave one version/four HTTP 409 conflicts. All Task 2 synthetic hosted browser/concurrency users and their class were removed, with remaining count zero. The Task 3 SQL fixture rolled back its synthetic rows. Local test safety guards are unchanged. The required 10-way concurrent attempt-start and start/publication race checks remain open; no measured capacity claim is established.

GitHub: `built-in-exams` tracks `origin/built-in-exams` at `4ad6619` (`fix: apply and verify attempt reservation migration`) on `https://github.com/cmacerden/Tori.git`. The handoff update itself may create a newer commit. Confirm local and remote HEAD before continuing or claiming a clean push.

User confirmed editor opening, could not confirm preview retention and requested selectable multiple-choice options. Agent Chrome checks verify updated previews/retention, but user confirmation is still pending. Ask through a short Works/Fails checklist when needed; record only their confirmed results.

Servers used: stale production server on port 3000; updated dev server was on 3001 (exec 70538). Recheck before giving a URL; restart the verified Tori process or run the manifest scripts as needed. Do not kill an unidentified process. On this Windows environment, localhost tests and Next build output needed sandbox escalation. Credentials and generated fixtures remain ignored; do not commit them. See docs/development.md for guarded hosted fixture preparation and cleanup.
