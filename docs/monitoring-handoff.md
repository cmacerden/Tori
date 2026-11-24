# Stage 3 monitoring handoff

Date: 2026-11-25. Status: handoff, not implementation evidence.

**Next session: work on the user-created `monitoring` branch.** Check `git status` and the current branch first; switch to `monitoring` only after confirming local changes will not be lost. Do not continue Stage 3 work on `main`, create another branch in its place, or overwrite the existing branch. The Stage 2 grading work was committed and pushed to `main` as `044c8ed`; confirm that `monitoring` contains the needed Stage 2 commit before implementing against it.

Read [AGENTS.md](../AGENTS.md), the [documentation guide](documentation-guide.md), [approved design](superpowers/specs/2026-11-18-tori-design.md), [architecture](architecture.md), [implementation progress](implementation-progress.md), the [master plan](superpowers/plans/2026-11-19-tori-implementation.md) and the [Stage 3 plan](superpowers/plans/2026-11-19-tori-p03-monitoring.md). The approved design governs product behavior; proposed plan steps are not evidence.

## Starting state

- P02 Tasks 1–5 are checked. Hosted rollback and authenticated grading Chrome checks passed; the user confirmed synthetic grading cleanup returned `remaining = 0`. Teacher review and student released-grade pages exist. Real student quiz starts remain gated until authenticated extension readiness exists; do not expose a start action or student-facing published-exam list prematurely.
- P01 Task 2 stays unchecked: recovery email arrives, but its link opens Login rather than the new-password form. The user authorized P02 work with this pending; do not claim foundation complete.
- Stage 3 has no usable extension or exam player yet. Follow the [Stage 3 plan](superpowers/plans/2026-11-19-tori-p03-monitoring.md) and implement only the approved scope: laptop Chrome Manifest V3, authenticated pairing and attempt binding, recoverable observations, five-second critical departures, over-30-second unknown-coverage gaps, and teacher reports after monitoring ends. Do not claim 30-student capacity without measurement.
- Use hosted Supabase through its dashboard, not Docker. Do not print `apps/web/.env.local` values. Keep local test safety guards and `welcome-site/.openai/` untouched; the latter was untracked when Stage 2 was pushed.

## Verification and handoff rules

Use failing focused tests before nontrivial implementation, then run applicable tests, typecheck, lint, build, SQL syntax and real Chrome checks. Ask the user to execute hosted migrations or synthetic SQL when necessary; record only checks they confirm. For manual UI testing, provide a short Works/Fails interactive checklist. Update the appropriate architecture/contracts, progress document and Stage 3 plan checkbox only when its required evidence passes. Preserve the distinction between monitoring, connectivity, completion, grading and release.
