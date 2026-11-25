# Monitoring protocol

Updated: 2026-11-25. **Status:** Stage 3 Task 1 backend, pairing-only Manifest V3 extension, allowed-page bridge, popup and student setup/readiness page implemented. The user confirmed the hosted migration and pairing/reservation/finalization rollback fixtures passed. Installed Chrome bridge/storage/popup checks pass against synthetic HTTP responses, not the hosted backend. Authenticated hosted extension pairing/start and the exam player remain unverified/unimplemented respectively. No student start/list action is exposed.

Product rules: [approved design](superpowers/specs/2026-11-18-tori-design.md#monitoring-rules-and-limits). Safe executable payloads: [shared contracts](../packages/contracts/src/monitoring.ts).

## Pairing and trust

1. A signed-in, email-verified Student posts `{classId, activityId}` from exactly `TORI_ORIGIN` to `/api/monitoring/pairing`. The user-scoped database RPC rechecks the stored role, enrollment, class/activity relationship and published-or-resumable state under locks.
2. The response contains a random 256-bit challenge, student/class/activity IDs, expiry and supported versions. Only its SHA-256 hash is persisted. Issuance invalidates earlier unredeemed challenges for that student/activity. At most five challenges per student per minute are issued, serialized across classes.
3. `/student/extension` can pass an activity-specific challenge through the isolated content script to the worker. The bridge checks same-window source, exact origin, protocol and correlated request ID. The worker independently checks its own extension sender ID, sender origin/URL, top-level frame, tab/window and strict payload shape; pairing is accepted only from that setup path. Redemption fetches only the fixed Tori endpoint from the extension context, without login cookies or redirects. Never put secrets in URLs, logs, localStorage, DOM attributes or popup output.
4. `/api/monitoring/connection` accepts only the exact `chrome-extension://TORI_EXTENSION_ID` origin and the supported protocol/extension versions. The server-only redemption RPC also requires the single-use unexpired challenge and its exact student/activity/extension binding. It rechecks verified Student identity and current enrollment; origin/ID alone cannot authenticate.
5. Redemption creates one private readiness row and a random 256-bit provisional credential. The database stores only its hash. The extension validates the response binding and stores the credential plus target tab/window only in Chrome `storage.session`, explicitly restricted to `TRUSTED_CONTEXTS`. The page/popup receive only allowlisted status and binding IDs, never the usable credential. Installed Chrome checks confirm the content script cannot read session credentials and `storage.local` stays empty.
6. The existing authenticated `start_quiz_attempt` RPC consumes fresh readiness and binds that credential to the reserved attempt/session in the same transaction. Its original authorization, deadlines, atomic reservation and safe public snapshot remain unchanged. Re-pair plus resume preserves the attempt/deadline and revokes previous credentials for that student/activity only after successful binding.
7. `/api/monitoring/contact` requires both the supported extension origin/version and `Authorization: Bearer <credential>`, plus `{connectionId, protocolVersion, extensionVersion}`. The RPC checks the token hash, expiry, revocation, verified identity, current enrollment and active bound attempt/session. A connection ID or login cookie is not a monitoring credential.

There is no production readiness bypass. Privileged synthetic SQL can still seed readiness without credentials for existing Stage 2 rollback/concurrency checks; browser roles cannot insert it or call the private reservation implementation.

The public extension ID is not a secret or attestation. Header spoofing outside Chrome, modified clients and client timestamps are not tamper-proof. Authenticated capabilities scope access; they do not establish honest monitoring observations.

## Extension boundary and local cleanup

- Development origin: exactly `http://127.0.0.1:3000`. The manifest and runtime sender checks agree; `localhost`, other ports/origins and unrelated sites are not supported by this build.
- Stable public unpacked ID: `micnaegjnmkjgfgfamcnbhiakoibppba`, derived from the committed manifest's public RSA key. No private signing key is stored. Changing that public key changes the supported ID and needs coordinated server configuration.
- Permissions: `storage` and the one Tori host permission only. No `tabs`, `history`, `webNavigation`, capture, notifications, alarms, external messaging or unrelated-site injection is requested in this pairing increment.
- Page status/contact is limited to the bound tab/window and current student. A new account identity clears old state; teacher/login views request clearing. Logout-form submission and direct login navigation also signal cleanup. Requests are serialized so a late pair/contact response cannot overwrite a later forget/logout.
- Forgetting pairing clears the local credential, not the server attempt or submission. Server expiry/re-pair revocation still applies. Transport failures preserve recoverable session credentials; a server denial or binding mismatch clears them.
- The popup's manual contact check and website readiness check are not a heartbeat or monitoring coverage proof. No focus observations are collected yet. Session storage survives worker suspension but disappears after browser exit; authenticated re-pair will be required.

Build/install instructions: [development guide](development.md#chrome-extension-development). Shared-device logout/account changes have unit and synthetic-server Chrome coverage, but real authenticated navigation/recovery still needs end-to-end verification.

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

The existing server deadline and ending functions remain authoritative. This increment does not implement credential renewal, automatic heartbeat delivery, event ingestion, focus observations, connection-gap classification, late recovery, warning delivery or retention jobs. Those are not implied by a successful contact.

## Remaining extension and Chrome gates

Task 1 still needs authenticated hosted website → extension → server → atomic start/resume checks and post-wrapper concurrency probes. The existing Chrome extension test uses a synthetic Tori document and mocked server responses; it proves actual Chrome mechanics, not hosted authorization or the authenticated readiness React page.

Before any monitored player is enabled, verify valid pairing and atomic start/resume plus replay, expiry, wrong account/activity/origin/version, foreign-page messages and shared-device state clearing. Later Stage 3 tasks supply observations, durable queues, gaps, recovery, player and private completed reports. Do not interpret backend contact as monitoring coverage.

## Verification

- Unit tests: `tests/unit/pairing.test.ts`, `tests/unit/pairing-routes.test.ts`, `tests/unit/extension-pairing.test.ts` and `tests/unit/extension-bridge.test.ts`.
- Chrome HTTP guards: `tests/e2e/pairing.spec.ts`; this is not an authenticated extension-pairing success test.
- Real installed-Chrome mechanics, synthetic HTTP server: `tests/e2e/extension-pairing.spec.ts`. Uses an isolated temporary profile and pipe-only `Extensions.loadUnpacked` test API; it does not modify the user's Chrome profile or write to Supabase. Tests run headless; the manual user popup/setup review is separate. Traces are disabled for capability-bearing tests.
- Hosted rollback fixture: [`tests/db/pairing.sql`](../tests/db/pairing.sql), run only after the migration on the explicitly selected development project. It checks denied identities, isolation, service-role-only redemption/contact, hashes, replay, expiry, rate limits, atomic binding, resume/revocation and ended-session rejection. It ends with `ROLLBACK`; do not execute partial fragments.
- Setup and hosted execution: [development guide](development.md#monitoring-pairing-backend-checks).
