# ADR 0005: Monitoring capability redemption

Date: 2026-11-25. Status: Accepted technical boundary. The user confirmed hosted migration/rollback and reservation/finalization compatibility checks passed; authenticated extension verification remains pending.

## Decision

Keep challenge issuance and attempt start on the existing verified student's Supabase client. Use a separate `server-only` Supabase service-role client exclusively for the extension redemption/contact RPCs. An extension carries no Tori login/refresh token or elevated Supabase key.

These RPCs are executable only by `service_role`; anonymous/authenticated clients cannot bypass the HTTP origin/version checks through the Data API. They still validate a random 256-bit single-use challenge or scoped credential and its server-stored identity/activity binding. Only SHA-256 hashes are persisted. The public extension ID/origin is an additional check, not authentication.

Wrap the existing private reservation transaction with the same public signature/response so credential binding/revocation happens atomically without duplicating attempt/deadline logic. Privileged synthetic readiness fixtures remain possible; production roles cannot mint arbitrary readiness.

## Alternatives and consequences

- Anonymous redemption RPCs would expose a route around server extension-origin enforcement.
- Relaying the monitoring credential through the website would unnecessarily expose it to page scripts.
- A separate custom backend/identity provider adds no necessary capability.

The web server now needs `SUPABASE_SERVICE_ROLE_KEY` for these two extension operations only. It must never be public, bundled, logged or committed. This increases server secret-management responsibility; ordinary account/class/quiz/grading code remains user-scoped. Missing configuration fails closed, without changing existing account flows.

The initial implementation used 15-minute active credentials and required re-pair plus same-attempt resume. The later [active renewal increment](../monitoring-protocol.md#active-credential-renewal-task-3) extends an already-valid bearer through the locked contact transaction. Keeping the same hash preserves the connection binding and makes lost responses retryable; this is a rolling lifetime, not token rotation or an exam deadline. Expired/revoked bearers still require authenticated re-pair as allowed by the attempt state. Cleanup, hosted integration and the remaining monitoring/player work remain gates.

Extension follow-up: use a Manifest V3 TypeScript bundle with only `storage` and the exact localhost Tori host permission. A public manifest key pins the unpacked ID; it is not a signing secret or client attestation. Content/worker checks are independent, and the page gets no usable monitoring token. Pair/contact/forget requests serialize to preserve logout/account clearing across in-flight responses. The popup and setup page explicitly distinguish pairing/contact from monitoring coverage.

Task 2 extends the pairing-only permission/storage boundary with user-approved notifications and a separate trusted local observation journal; see [ADR 0006](0006-local-focus-observation.md). Capabilities remain session-only.
