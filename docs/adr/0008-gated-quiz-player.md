# ADR 0008: Gated player, student projections and answer revisions

Date: 2026-11-29. Status: Accepted. Update 2026-11-30: hosted development migration, player rollback and five compatibility fixtures passed (user-confirmed); the authenticated journey passed; Student entry was enabled by explicit user direction for a testing deployment while the remaining start/negative and monitoring gates stay open.

## Decision

Build Stage 3 Task 4 without exposing Student Start/list actions. Use a server-only constant shared by the pages and actions, not a client or URL bypass. Reuse the existing atomic reservation/finalization RPCs, cookie-scoped Student client and extension bridge; do not introduce another elevated client.

Keep readiness and the player in one canonical activity document so Chrome's bound tab/window does not change after reservation. Allow pairing there only when its class/activity IDs match the server-issued challenge. Authenticated monitoring recovery remains on the existing setup page.

Use narrow security-definer Student projections rather than broadening quiz-version RLS. Read original attempt content and answers consistently under the same class-then-attempt lock order. Reconcile overdue attempts through the existing ending transaction.

Store a durable answer revision on the attempt: an empty full-answer map has no answer rows from which to derive a revision. Permit exact immediately preceding save retries to handle lost acknowledgements, but reject stale changed content. Validate and separately retain late answer drafts, including zero-revision late acknowledgements. Bound answer-set transport and fix matching validation to keep left/right IDs distinct.

Serialize client saves, refreshes and submission. Keep scoped website-local drafts before networking, preserve edits made during a request, and require explicit stale-copy resolution. Client countdown zero only requests authoritative server reconciliation.

## Consequences

- Requires the new migration and rollback fixture before hosted player tests. Nothing applies or enables itself.
- Local storage is a recoverable convenience with visible failure/expiry/cleanup behavior, not authoritative answers or honest timestamps.
- Existing teacher grade preparation/release stays independent; the player exposes no grading keys or unreleased scores.
- [Exam-player contract](../exam-player.md) is authoritative for entry, transport budgets, drafts and verification limitations.
