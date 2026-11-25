# Next-session handoff — Tori monitoring

Updated: 2026-11-25 (Asia/Singapore).

## Start here

- Work in this checkout on the existing **`monitoring`** branch. Do not switch to `main`, create a replacement branch, or touch untracked `welcome-site/.openai/`. The backend commit `84fc827` and extension/UI commit `6c63f77` are local; nothing was pushed. Verify `git status` first.
- Read `AGENTS.md`, [documentation guide](documentation-guide.md), [implementation progress](implementation-progress.md), [approved design](superpowers/specs/2026-11-18-tori-design.md), [Stage 3 plan](superpowers/plans/2026-11-19-tori-p03-monitoring.md), [monitoring protocol](monitoring-protocol.md), and [pairing ADR](adr/0005-monitoring-pairing.md). The approved design governs behavior.
- Use `npm.cmd` on Windows (PowerShell blocks `npm.ps1`). The site may be running at `http://127.0.0.1:3000`; **verify** before directing the user to it. Never read, print, request, or commit `apps/web/.env.local` or the elevated Supabase key.

## Current implementation and evidence

- P01 Task 2 remains unchecked: emailed password-recovery links open Login. P02 Tasks 1–5 are implemented; the real student exam player is **not** present.
- P03 Task 1 is **partially implemented and unchecked**: authenticated challenge issuance, redemption/contact endpoints, atomic reservation wrapper, pairing-only MV3 extension (ID `micnaegjnmkjgfgfamcnbhiakoibppba`), page bridge, owl-branded popup, `/student/extension` setup page and session-scoped credentials. No student activity list or Start action is exposed.
- User confirmed the hosted pairing migration and rollback checks; installed Chrome shows the owl/popup correctly. After configuring `TORI_EXTENSION_ID` and a modern Supabase `sb_secret_` key under the existing server-only `SUPABASE_SERVICE_ROLE_KEY` name privately, the user confirmed real Chrome **Paired for readiness** and website **Last contact confirmed: paired for readiness**. This does **not** prove monitoring coverage.
- User ran `tests/db/hosted-browser-verify.sql` against browser-created readiness and reported **PASS** for SQL-role start/resume, binding, replay and ended-contact checks; it rolled back. In a bounded ten-request HTTP race after `tests/db/hosted-concurrency-seed.sql`, one start succeeded and nine returned `42501` because the wrapper revoked competing pre-issued credentials. The user's read-only hosted SQL confirmed **one attempt, one monitoring session, one bound credential**. The corrected Node probe permits those denials, but was **not rerun**. `tests/db/hosted-browser-cleanup.sql` returned **0 remaining synthetic users**. No fixture accounts remain.
- The setup page now keeps **Pair for readiness** visible; without URL context it provides labeled development-only class/activity ID fields. Safe errors distinguish missing server configuration, origin/login, invalid request, and database denial without exposing raw exceptions. The popup **Check contact** checks status; it does not initiate pairing.
- Last checks on this increment: **120 unit tests**, workspace typecheck (passed after avoiding concurrent `.next/types` generation), lint, production webpack build, three focused Chrome tests; SQL statement parsing including new hosted scripts. SQL parsing is not hosted execution. See [progress](implementation-progress.md) for exact chronology.

## Next action: prioritize actual monitoring

1. Implement P03 Task 2's smallest complete focus/departure reducer and Chrome adapters. Merge tab/window/minimize/other-app signals into one departure; record brief returns and exactly one critical event at 5 continuous seconds. Reconcile ambiguous focus after 250 ms without moving the observed departure time. Persist observations before transport and prove real Chrome worker suspension, sleep/refresh, focus and notification-denied behavior. Do not claim monitoring coverage until delivery and recovery exist.
2. Build P03 Task 3 delivery/recovery next: authenticated bound event ingestion, deduplication, persistent queue/ack, >30-second unknown-coverage gaps and late recovery. Keep observed events distinct from missing coverage.
3. Only after readiness, observation and delivery are integrated, expose the guarded built-in exam player and atomic Start/resume (Task 4); then completed teacher reports (Task 5). Keep no monitoring bypass or student Start/list action meanwhile.
4. Revisit Task 1's remaining real-Chrome hosted negatives (wrong identity/activity/origin/version, replay/expiry) and browser exam-start flow when the player exists. The existing synthetic accounts were deleted; create a fresh bounded fixture for further hosted tests. Do not mark Task 1 complete on the SQL-role test alone. Measure 30-student load separately before any capacity claim.

## Constraints and housekeeping

- Pairing-only Chrome uses `storage` and exact `http://127.0.0.1:3000/*` host permission; only the server-only redemption/contact client may use the elevated key. Do not put credentials in the extension, `NEXT_PUBLIC_*`, fixtures, screenshots or chat. Preserve the stable public extension ID.
- Hosted Supabase SQL Editor is the approved path; Docker is not required. Do not reapply migration `202611190007` or rerun committed fixtures without checking state. Test safety guards remain intact.
- Keep phase plan checkboxes evidence-based; partial evidence belongs in `docs/implementation-progress.md`. When requesting manual tests, provide a short interactive Works/Fails/Not checked checklist and record only confirmed results.
- The current increment and this handoff are to be committed on `monitoring`, **not pushed** unless requested. Do not include untracked `welcome-site/.openai/`.
