# ADR 0007: Active monitoring ingestion and transport gaps

Date: 2026-11-27. Status: Accepted for the partial Task 3 delivery increment, extended with after-end recovery. Synthetic-server Chrome and disposable-PostgreSQL checks passed; a controlled user-run hosted recovery happy path was subsequently confirmed. Complete hosted player/start/negative checks remain pending.

## Decision

Use the existing server-only extension client and contact transaction to admit event batches. Keeping contact and ingestion in one transaction means an invalid or conflicting batch acknowledges nothing and does not move latest contact. Store private observations by session/event ID and session/source-connection sequence. Exact replays preserve the original receipt time. Re-pair recovery during the same attempt keeps the prior source connection and proves scope using the new active bearer; it does not restore the old capability.

Store transport gap spans separately from observations in the session update transaction. The next contact or end closes a span, using server timestamps only. This preserves actual missed-contact intervals without a heartbeat history, a new scheduler, or claims about what the student did. A still-open gap can be derived from latest contact without inventing an end.

The extension snapshots/reserves and applies exact acknowledgements through its existing serialized storage queue, but fetches outside that queue. This prevents a slow network request from blocking focus persistence or restoring a logged-out/re-paired capability. A best-effort active timer sends bounded batches or empty-queue contact, with retry state in trusted session storage. No new permissions or worker keepalive guarantee.

Count overflow against the evicted record's original binding. Send a cumulative, separately acknowledged notice in the same batch transaction. Store its maximum count separately from focus and gaps so the same evictions aren't counted again on retry. Eviction before local acknowledgement is not a confirmed server loss.

After an attempt ends, accept late journal records through a separate website-registered, hashed grant rather than the ended active credential. The extension proposes only a hash for attempts it holds records for; the verified student's server session selects one ended, enrolled, same-student attempt paired with the configured extension within 24 hours of the effective end. Upload reuses the same bounded storage path with a separate RPC and marks receipt as after-end. It does not move contact, renew a capability, reopen the attempt or touch submission, answers, deadlines or grades. A grant is capped at 15 minutes and never past the 24-hour cutoff; recovery records after the effective end are refused.

## Consequences

- There is no new browser permission or privileged application client. New detailed tables cannot be read through browser roles; the completed teacher report is a separate task.
- Active ingestion rejects an ended session; recovery uses its own grant, locks, window and receipt flag. Ended attempts stay ended.
- The controlled hosted recovery result does not establish the complete player/negative/renewal workflow, retention or live capacity. [Monitoring protocol](../monitoring-protocol.md#active-ingestion-and-transport-gaps-task-3-partial) is the authoritative request/lifecycle description.
