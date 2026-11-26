# Monitoring protocol

Updated: 2026-11-25. **Status:** Stage 3 pairing backend/extension, bridge and readiness page exist. The user confirmed real hosted readiness pairing and sequential SQL-role start/resume; the bounded race produced one attempt/session/credential. Task 1 still lacks the complete authenticated browser start and negative checks. Task 2 now has an active-attempt focus reducer, Chrome adapters and a private local observation journal; physical sleep/other-app/notification checks remain pending. Delivery, server gap classification and the exam player are not implemented. No student start/list action is exposed; neither readiness nor local observations prove monitoring coverage.

Product rules: [approved design](superpowers/specs/2026-11-18-tori-design.md#monitoring-rules-and-limits). Safe executable payloads: [shared contracts](../packages/contracts/src/monitoring.ts).

## Pairing and trust

1. A signed-in, email-verified Student posts `{classId, activityId}` from exactly `TORI_ORIGIN` to `/api/monitoring/pairing`. The user-scoped database RPC rechecks the stored role, enrollment, class/activity relationship and published-or-resumable state under locks.
2. The response contains a random 256-bit challenge, student/class/activity IDs, expiry and supported versions. Only its SHA-256 hash is persisted. Issuance invalidates earlier unredeemed challenges for that student/activity. At most five challenges per student per minute are issued, serialized across classes.
3. `/student/extension` can pass an activity-specific challenge through the isolated content script to the worker. The bridge checks same-window source, exact origin, protocol and correlated request ID. The worker independently checks its own extension sender ID, sender origin/URL, top-level frame, tab/window and strict payload shape; pairing is accepted only from that setup path. Redemption fetches only the fixed Tori endpoint from the extension context, without login cookies or redirects. Never put secrets in URLs, logs, localStorage, DOM attributes or popup output.
4. `/api/monitoring/connection` accepts only the exact `chrome-extension://TORI_EXTENSION_ID` origin and the supported protocol/extension versions. The server-only redemption RPC also requires the single-use unexpired challenge and its exact student/activity/extension binding. It rechecks verified Student identity and current enrollment; origin/ID alone cannot authenticate.
5. Redemption creates one private readiness row and a random 256-bit provisional credential. The database stores only its hash. The extension validates the response binding and stores the credential plus target tab/window only in Chrome `storage.session`, explicitly restricted to `TRUSTED_CONTEXTS`. The page/popup receive only allowlisted status and binding IDs, never the usable credential. Installed Chrome checks confirm the content script cannot read session credentials or the separate private local journal. Readiness alone creates no observations.
6. The existing authenticated `start_quiz_attempt` RPC consumes fresh readiness and binds that credential to the reserved attempt/session in the same transaction. Its original authorization, deadlines, atomic reservation and safe public snapshot remain unchanged. Re-pair plus resume preserves the attempt/deadline and revokes previous credentials for that student/activity only after successful binding.
7. `/api/monitoring/contact` requires both the supported extension origin/version and `Authorization: Bearer <credential>`, plus `{connectionId, protocolVersion, extensionVersion}`. The RPC checks the token hash, expiry, revocation, verified identity, current enrollment and active bound attempt/session. A connection ID or login cookie is not a monitoring credential.

There is no production readiness bypass. Privileged synthetic SQL can still seed readiness without credentials for existing Stage 2 rollback/concurrency checks; browser roles cannot insert it or call the private reservation implementation.

The public extension ID is not a secret or attestation. Header spoofing outside Chrome, modified clients and client timestamps are not tamper-proof. Authenticated capabilities scope access; they do not establish honest monitoring observations.

## Extension boundary and local cleanup

- Development origin: exactly `http://127.0.0.1:3000`. The manifest and runtime sender checks agree; `localhost`, other ports/origins and unrelated sites are not supported by this build.
- Stable public unpacked ID: `micnaegjnmkjgfgfamcnbhiakoibppba`, derived from the committed manifest's public RSA key. No private signing key is stored. Changing that public key changes the supported ID and needs coordinated server configuration.
- Permissions: `storage`, `notifications` (user-approved for Task 2) and the one Tori host permission. Chrome tab/window activation and identity APIs need no broad `tabs` permission when URLs/titles are not read. No `history`, `webNavigation`, capture, alarms, external messaging or unrelated-site injection.
- Page status/contact is limited to the bound tab/window and current student. A new account identity clears old state; teacher/login views request clearing. Logout-form submission and direct login navigation also signal cleanup. Requests are serialized so a late pair/contact response cannot overwrite a later forget/logout.
- Forgetting pairing/logout/account change clears the credential and local journal, not the server attempt or submission. Re-pair retains only the same student's unsent observations. Server denial/binding mismatch clears the capability and stops observation, preserving the private journal for future authenticated recovery. Transport failures preserve session credentials. Server expiry/re-pair revocation still applies.
- The popup's manual contact check and website readiness check are not a heartbeat or monitoring coverage proof. Session storage survives worker suspension but disappears after browser exit; authenticated re-pair will be required.
- Focus observation starts only after a validated contact response supplies active attempt/session IDs. Provisional readiness never starts it. The active context is stored alongside the session credential; the page cannot choose an attempt. Credential expiry stops observation. Automatic contact/renewal and the player's end/target-navigation lifecycle remain Tasks 3–4.

Build/install instructions: [development guide](development.md#chrome-extension-development). Shared-device logout/account changes have unit and synthetic-server Chrome coverage, but real authenticated navigation/recovery still needs end-to-end verification.

## Local focus observations (Task 2, partial)

Executable schemas: `observationContextSchema` and `monitoringObservationSchema` in the shared contracts. These are local records, not an implemented ingestion API. Each event has a random ID, increasing sequence, student/activity/attempt/session/connection binding, device time, departure ID/time, signals, nullable observed duration, recovery/clock metadata and an optional warning outcome. Class authorization remains derived by the server from the bound activity/attempt, never a page assertion.

- Synchronous worker listeners read only tab/window IDs, active/focused/minimized state and target existence. Window bounds changes also trigger a fresh sample: Windows minimize/restore may not emit a usable focus-change event. Overlapping signals form one departure; all must clear before return. `WINDOW_ID_NONE` is reconciled after 250 ms, preserving the original observed timestamp. Confirmed short departures remain recorded.
- Monotonic elapsed time, not wall-clock tick counts, controls the 5,000 ms threshold. There is one critical event per continuously observed departure. While away, best-effort one-second focus samples and a remaining-threshold timer recheck actual context; alarms are not used. Sub-millisecond values are rounded down, never up into a critical event.
- Worker restart/re-pair, an observation delay over two seconds while away, or backwards/divergent clocks records `coverage-interrupted` with no duration. It ends the old observed interval; a current away state begins a new interval. Existing events remain intact. This conservative local uncertainty is **not** Task 3's server transport gap or the strictly-over-30-second monitoring-interruption flag. A stopped worker/sleep cannot prove continuous five-second absence.
- `chrome.storage.local` is restricted to `TRUSTED_CONTEXTS` before any journal access. It contains minimal bound state and up to 5,000 observations, no credentials, URLs or titles. Overflow increments `droppedEvents`; sequence holes remain visible. Records expire after 24 hours, pruned on the next worker observation/setup check, including when unpaired. This is a pending-delivery recovery window, not server retention. The fixed-shape queue is below the proposed 5 MiB budget.
- Observation and warning-attempt records are saved **before** the notification API is called. Outcomes are `accepted`, `denied` or `failed`; none means “seen.” No warning is injected into unrelated pages. Storage/API failures stop that observation cycle and show an extension `!` badge; a later successful cycle records uncertainty rather than pretending uninterrupted coverage.
- Pair/contact/clear and observation writes share the existing serialized work queue. A delayed queued focus callback resamples current state and records uncertainty; it cannot reconstruct continuous coverage from stale callbacks. Logout cannot be undone by a late journal write. Browser exit/update removes the session capability but retains unsent private observations; explicit Forget removes them.

No upload, acknowledgement, authenticated late recovery, automatic credential renewal or teacher report exists yet. Without the player there is no public active-attempt monitoring flow; Chrome tests supply synthetic active-contact responses. Technical decision: [ADR 0006](adr/0006-local-focus-observation.md).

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

The existing server deadline and ending functions remain authoritative. This increment does not implement credential renewal, automatic heartbeat delivery, event ingestion, server connection-gap classification, authenticated late recovery or server retention jobs. Local focus observations and warning API attempts are implemented separately above; they do not establish complete monitoring.

## Remaining extension and Chrome gates

Task 1 still needs the complete authenticated browser atomic start/resume and remaining hosted negative checks. Hosted readiness pairing, sequential SQL-role verification and a bounded post-wrapper race were user-confirmed; the corrected race probe itself was not rerun. The Chrome extension test uses a synthetic Tori document and mocked server responses; it proves actual Chrome mechanics, not hosted authorization or the authenticated readiness React page. Task 2 physical sleep/wake, minimize/other-app focus and OS-denied notifications remain pending.

Before any monitored player is enabled, verify valid pairing and atomic start/resume plus replay, expiry, wrong account/activity/origin/version, foreign-page messages and shared-device state clearing. Later Stage 3 tasks supply observations, durable queues, gaps, recovery, player and private completed reports. Do not interpret backend contact as monitoring coverage.

## Verification

- Unit tests: `tests/unit/pairing.test.ts`, `tests/unit/pairing-routes.test.ts`, `tests/unit/extension-pairing.test.ts` and `tests/unit/extension-bridge.test.ts`.
- Focus unit/adapter tests: `tests/unit/focus-observer.test.ts` and `tests/unit/focus-chrome.test.ts`: threshold/overlap/250 ms boundaries, clocks, active-only gating, worker recovery uncertainty, denied/failed notifications, storage failures, overflow, expiry and serialized cleanup.
- Chrome HTTP guards: `tests/e2e/pairing.spec.ts`; this is not an authenticated extension-pairing success test.
- Real installed-Chrome mechanics, synthetic HTTP server: `tests/e2e/extension-pairing.spec.ts`. Uses an isolated temporary profile and pipe-only `Extensions.loadUnpacked` test API; it does not modify the user's Chrome profile or write to Supabase. Also checks readiness produces no observations, active tab departure/critical/return, active refresh, an actually stopped/restarted worker, private local storage and browser-exit queue persistence/session-token loss. Tests run headless without opening worker DevTools; physical focus/sleep/notification review remains separate. Traces are disabled for capability-bearing tests.
- Physical checks: [`tests/manual/focus-chrome.mjs`](../tests/manual/focus-chrome.mjs) opens an isolated synthetic active session with a bounded, credential-free journal view and no real network/backend access. [Manual instructions](manual-focus-check.md) distinguish observed logs from user-confirmed results and OS suppression from Chrome permission denial. `--smoke` is an assert-based harness check, not a physical sleep/focus/notification pass.
- Hosted rollback fixture: [`tests/db/pairing.sql`](../tests/db/pairing.sql), run only after the migration on the explicitly selected development project. It checks denied identities, isolation, service-role-only redemption/contact, hashes, replay, expiry, rate limits, atomic binding, resume/revocation and ended-session rejection. It ends with `ROLLBACK`; do not execute partial fragments.
- Setup and hosted execution: [development guide](development.md#monitoring-pairing-backend-checks).
