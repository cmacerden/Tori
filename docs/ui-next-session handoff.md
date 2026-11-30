# UI next-session handoff

Updated: 2026-11-30 (Asia/Singapore).

## Workspace and Git

Continue UI work in `C:\Users\Maxenne Acerden\.codex\worktrees\tori-main-ui\Tori` on `main`. Read AGENTS.md and the documentation guide before changes. `origin/monitoring` has been merged into this local `main`; the merge and follow-up fixes are not pushed to `origin/main`. Inspect worktree status before editing and do not overwrite the separate original checkout.

Earlier UI commits pushed to `origin/main` include `c130038` (teacher and student dashboards), `fcf842d` (login password visibility), and `5c531f7` (teacher classroom restyle). Local merge commit `266fa85` and verification commit `396cd8b` are ahead of `origin/main`; the post-merge UI fixes described below are uncommitted. This handoff remains a local, untracked file and should be preserved.

## Current UI

The teacher overview and My classes use the updated Tori design. The student dashboard and profile were also updated; retain their existing working features and avoid exposing student exam starts before integrated Stage 3 readiness. The login password has a show/hide eye control.

The teacher classroom detail page follows the user's supplied `C:\Users\Maxenne Acerden\Downloads\SIA Classroom Redesign.html` and subsequent browser comments. It includes the original Tori owl, a banner matching the class card, real student/exam and published/draft counts, exam and student rows, class details, and code generation with a copy icon. Existing actions and authorization remain in place. Card colors currently follow class order, so they may change when classes are added or removed.

Relevant files: `apps/web/src/app/teacher/classes/[id]/page.tsx`, `classroom.css` alongside it, `apps/web/src/app/teacher/teacher-dashboard.css`, `apps/web/src/features/classes/forms.tsx`, and `apps/web/src/app/globals.css`. Use original project logos and assets.

## Welcome page motion update

Commit `f60d3ae` (`Enhance welcome page motion`) is on local `main` and includes the reviewed standalone welcome-site motion and setup layout. It updates only `welcome-site/dist/app.js`, `index.html`, and `styles.css`; the unrelated documentation changes remain separate. The local preview is served from `welcome-site/dist` at `http://127.0.0.1:4175/`.

The welcome page now has a gliding center navigation pill, a single small reverse-moving text marquee that speeds up with scroll, and a three-step full-width setup section with peach/mint/blue backgrounds, snapping, a vertical three-dot tracker, active-step card enlargement, entrance animation, and reduced-motion support. The classroom dashboard card tilts toward the pointer with a soft highlight; the hero word “blinks” has a slow glint; the classroom sticker is lowered. Removed the illustrative-example caption and “Welcome page concept” footer label.

This is still the standalone `welcome-site/dist` page, which does not have Log in/Create account links. Port 3000 currently serves the stale separate checkout and must not be used to review current-main UI. The account-linked current-main application is served from this worktree on port 3001. Do not assume port 4175 is that application.

The separate design preview was `http://127.0.0.1:4176/`; it was closed after integration. Preview at port 4175 should be refreshed to show the current main files. The final integration was syntax checked before the last footer edits; browser visual verification after integration and the latest two label removals is still pending.

## Next steps and checks

Ask the user which screen to restyle next; the previously suggested sequence included Create a quiz. Use the user's design references, ui-ux-pro-max where applicable, and responsive layouts while preserving working behavior. Check the latest user requests before assuming that sequence remains current.

The classroom UI typecheck passed during implementation. Browser screenshots supplied by the user guided spacing, but the final copy-to-clipboard interaction and final responsive layout were not independently browser-verified. Test those without exposing real enrollment codes in logs or screenshots. The generated code is shown only when returned by the server; do not imply it can be recovered later.

The main development preview has used `npm.cmd run dev --workspace @tori/web -- --port 3001` and http://127.0.0.1:3001; check whether it is still running. The ignored `apps/web/.env.local` contains only public Supabase configuration; never print or commit credentials.

Password recovery remains unresolved: the email link opens login instead of the new-password form. Do not mark it complete. Preserve server authorization, class ownership, RLS, grading/release boundaries, monitoring boundaries and local test safety guards. Do not claim monitoring or capacity readiness from these UI changes.

## Post-merge fixes

Local `main` includes the monitoring merge plus two follow-up UI fixes. Continue from this worktree; do not use the stale server from the other checkout on port 3000.

- Teacher grade review now receives late recovered drafts through the owning-teacher-only `review_attempt` RPC and shows them in a separate amber panel. They remain review context only: submitted answers are unchanged and points are never adjusted automatically.
- Student Extension Setup now uses the latest sidebar/dashboard design, appears in student navigation, has clearer installation/privacy guidance, and keeps fixture IDs under Advanced testing options. Pairing, recovery and Forget behavior are unchanged.
- New hosted migration: `supabase/migrations/202611300001_teacher_recovered_drafts.sql`. It has not been applied. The updated rollback fixture is `tests/db/grading-release.sql`.
- Relevant UI files: `apps/web/src/app/student/extension/page.tsx`, its `extension.css`, `apps/web/src/features/attempts/readiness.tsx`, `apps/web/src/app/student/student-nav.tsx`, the teacher grades page, `apps/web/src/features/grading/review.tsx` and its `grades.css`.

Verification passed: 211 unit tests, workspace typecheck, lint with the existing generated welcome warning, SQL statement parsing, webpack production build and extension build. The current-main server is running at `http://127.0.0.1:3001`; the teacher grade page was opened there and confirmed to use the latest sidebar shell. All available quizzes had no submitted attempts, so the recovered-draft panel could not be visually exercised. Student Extension Setup still needs an authenticated Student visual check. Apply the migration and run the rollback fixture before claiming the teacher projection works on hosted Tori.
