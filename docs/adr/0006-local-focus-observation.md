# ADR 0006: Active-attempt local focus observation

Date: 2026-11-25. Status: Accepted technical boundary; Stage 3 Task 2 remains partial.

## Decision

Extend the existing MV3 worker with a pure focus reducer and narrow Chrome adapters. A validated **active** contact response, not provisional readiness or a page-supplied ID, supplies attempt/session scope. Preserve the stable extension ID. Add only the user-approved `notifications` permission; do not request broad tab/history access.

Store capabilities in trusted `storage.session`; store bounded, credential-free observations separately in trusted `storage.local`. Reuse the existing serialization for capability changes and journal writes so logout cannot race a late observation write. Retain the same student's unsent records through re-pair/update/browser exit; explicit Forget/logout/account changes clear private local state.

Use monotonic elapsed time for the five-second boundary. Poll focus best-effort while away, but stop claiming continuity across worker restart, late execution or clock anomalies. Unknown intervals have no invented duration or critical escalation. Persist each observation and warning attempt before dispatching the notification; API acceptance never proves visibility.

Exact current schema, limits, cleanup and lifecycle rules live in the [monitoring protocol](../monitoring-protocol.md#local-focus-observations-task-2-partial).

## Consequences

- Successful pairing remains a readiness/contact check, not proof of observation or delivery.
- A conservative uncertain interval may require teacher interpretation; missing execution is never evidence of cheating.
- No new backend schema or privileged client is needed for this local increment. Task 3 still owns authenticated ingestion, acknowledgements, transport gaps, credential renewal and late recovery.
- The player/end/target-navigation lifecycle, OS-level focus/sleep/notification verification and actual 30-student capacity remain gates. Do not expose student Start/list actions or check Task 2 complete on unit/headless evidence.
