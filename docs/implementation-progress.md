# Implementation progress

Updated: 2026-11-19. Worktree: tori-foundation, based on commit 136d6d3.

| Stage | Status |
| --- | --- |
| 1. Foundation | Scaffold, account/class code and migrations added. Database and authenticated browser checks pending. |
| 2–5 | Not started. |

Implemented source: public/account pages, verified actor guards, immutable role setup, class creation/editing, random rotatable invite codes, immediate enrollment, ownership/RLS migrations and role dashboards.

Verified locally so far: 30 unit checks, five installed-Chrome welcome/account/anonymous-access checks, TypeScript, lint and production build. Final clean-install verification is recorded in the execution ledger.

Pending: Docker/Supabase startup, migrations, live database/RLS/concurrency tests, verification/reset email flows, authenticated create/join/rotate/remove, long names, keyboard flow and 200% zoom. No capacity or monitoring claims have been validated.

The user authorized continuing source work while database verification is pending. Keep Stage 1 open; do not proceed to an exam pilot or mark dependent database work complete.

Setup and test commands: [development guide](development.md). Product scope: [approved design](superpowers/specs/2026-11-18-tori-design.md).
Welcome integration: the app serves the existing welcome-site source at /. Its design, owl artwork, classroom tabs and preview dialog are preserved. The header Log in opens /login; a footer Create account link opens /register. Generated assets are rebuilt by dev/build scripts. The original welcome-site files are unchanged.
Independent review: account/session error cases were fixed with reproducing tests. Invite generation/HMAC verification moved into PostgreSQL; stored digests are not accepted by enrollment. Added local SQL tests for unverified subjects and digest replay, strengthened RPC error/rate-limit assertions, and added a live password/recovery test. These database changes remain unverified until Docker runs. PostgreSQL statement parsing passed; it does not execute function bodies or access policies.