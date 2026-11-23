# Implementation progress

Updated: 2026-11-24. Worktree: tori-foundation, based on commit 136d6d3.

| Stage | Status |
| --- | --- |
| 1. Foundation | Tasks 1, 3 and 4 checked. Task 2 remains open: password recovery fails after email delivery. |
| 2. Built-in exams | Task 1 complete; quiz authoring and attempts are not built. |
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

2026-11-24 direction: the user chose to resume P02 while P01 password recovery remains open. P02 Task 2 is in progress; Task 1 is checked, and Tasks 2–5 remain unchecked. Keep the P01 recovery improvement visible and verify it before claiming foundation complete.
