# Monitoring protocol

Updated: 2026-11-25. **Status:** Stage 3 Task 1 backend implemented. The user confirmed the hosted migration, pairing rollback fixture and existing reservation/finalization rollback fixtures passed. Authenticated extension pairing is unverified: there is no usable extension, page bridge, popup, readiness UI or player yet. No student start/list action is exposed.

Product rules: [approved design](superpowers/specs/2026-11-18-tori-design.md#monitoring-rules-and-limits). Safe executable payloads: [shared contracts](../packages/contracts/src/monitoring.ts).

## Pairing and trust

1. A signed-in, email-verified Student posts `{classId, activityId}` from exactly `TORI_ORIGIN` to `/api/monitoring/pairing`. The user-scoped database RPC rechecks the stored role, enrollment, class/activity relationship and published-or-resumable state under locks.
2. The response contains a random 256-bit challenge, student/class/activity IDs, expiry and supported versions. Only its SHA-256 hash is persisted. Issuance invalidates earlier unredeemed challenges for that student/activity. At most five challenges per student per minute are issued, serialized across classes.
3. **Pending extension implementation:** the allowed-page bridge passes that challenge to the worker. The worker must validate the sender's Tori origin, target tab and supported message shape, then redeem from its own extension context. Never put secrets in URLs, logs, localStorage, DOM attributes or popup output.
4. `/api/monitoring/connection` accepts only the exact `chrome-extension://TORI_EXTENSION_ID` origin and the supported protocol/extension versions. The server-only redemption RPC also requires the single-use unexpired challenge and its exact student/activity/extension binding. It rechecks verified Student identity and current enrollment; origin/ID alone cannot authenticate.
5. Redemption creates one private readiness row and a random 256-bit provisional credential. The database stores only its hash. The response's usable credential is intended exclusively for trusted Chrome `storage.session`, not website code or persistent extension storage. **Session storage enforcement is pending the extension.**
6. The existing authenticated `start_quiz_attempt` RPC consumes fresh readiness and binds that credential to the reserved attempt/session in the same transaction. Its original authorization, deadlines, atomic reservation and safe public snapshot remain unchanged. Re-pair plus resume preserves the attempt/deadline and revokes previous credentials for that student/activity only after successful binding.
7. `/api/monitoring/contact` requires both the supported extension origin/version and `Authorization: Bearer <credential>`, plus `{connectionId, protocolVersion, extensionVersion}`. The RPC checks the token hash, expiry, revocation, verified identity, current enrollment and active bound attempt/session. A connection ID or login cookie is not a monitoring credential.

There is no production readiness bypass. Privileged synthetic SQL can still seed readiness without credentials for existing Stage 2 rollback/concurrency checks; browser roles cannot insert it or call the private reservation implementation.

The public extension ID is not a secret or attestation. Header spoofing outside Chrome, modified clients and client timestamps are not tamper-proof. Authenticated capabilities scope access; they do not establish honest monitoring observations.

## Implemented budgets and lifecycle

| Item | Behavior |
| --- | --- |
| Protocol / extension version | Exactly `1` / `0.1.0`; unsupported versions fail closed |
| Challenge | 60 seconds, single use; 32 random bytes encoded as 64 lowercase hex characters |
| Provisional credential / readiness | 60 seconds from redemption; readiness contact must be within 20 seconds at start |
| Active credential | 15 minutes from successful start/resume; no automatic renewal implemented yet |
| Contact | Refreshes provisional readiness or upserts the session's latest server contact; no heartbeat history |
| Ending | Submission/timeout/closure makes active contact fail; contact cannot reopen attempts or extend deadlines |
| Request / response | POST JSON, at most 2 KiB streamed body; strict allowlisted fields; `Cache-Control: no-store`; generic errors, no permissive CORS |
| Cleanup | Challenge issuance prunes that student's challenge rows older than one day. Full expired credential/readiness cleanup is pending before pilot use |

The existing server deadline and ending functions remain authoritative. This increment does not implement credential renewal, extension logout/shared-device cleanup, event ingestion, focus observations, connection-gap classification, late recovery, warning delivery or retention jobs. Those are not implied by a successful contact.

## Remaining extension and Chrome gates

Task 1 still needs a narrow-permission Manifest V3 extension, a stable unpacked ID, a validated allowed-page bridge, session-only token storage, popup/readiness UI, and authenticated real-Chrome checks. Installation documentation must follow the actual extension build; no extension build/install command exists yet.

Before any monitored player is enabled, verify valid pairing and atomic start/resume plus replay, expiry, wrong account/activity/origin/version, foreign-page messages and shared-device state clearing. Later Stage 3 tasks supply observations, durable queues, gaps, recovery, player and private completed reports. Do not interpret backend contact as monitoring coverage.

## Verification

- Unit tests: `tests/unit/pairing.test.ts` and `tests/unit/pairing-routes.test.ts`.
- Chrome HTTP guard only: `tests/e2e/pairing.spec.ts`; this is not an extension-pairing success test.
- Hosted rollback fixture: [`tests/db/pairing.sql`](../tests/db/pairing.sql), run only after the migration on the explicitly selected development project. It checks denied identities, isolation, service-role-only redemption/contact, hashes, replay, expiry, rate limits, atomic binding, resume/revocation and ended-session rejection. It ends with `ROLLBACK`; do not execute partial fragments.
- Setup and hosted execution: [development guide](development.md#monitoring-pairing-backend-checks).
