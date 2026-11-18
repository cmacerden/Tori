# Tori Stage 3: Chrome Monitoring Implementation Plan

> **For agentic workers:** Use superpowers:subagent-driven-development or superpowers:executing-plans. Track tasks with checkboxes.

**Goal:** Deliver the first complete monitored built-in exam, including recovery and reports.

**Architecture:** Authenticated pairing binds extension to attempt. Persistent state/queues survive worker restarts; server ingestion deduplicates observations and preserves uncertainty.

**Tech Stack:** Existing app, Manifest V3, Chrome APIs, TypeScript bundle and real laptop Chrome.

**Spec:** [Approved design](../specs/2026-11-18-tori-design.md); [master rules](2026-11-19-tori-implementation.md). Requires Stages 1–2.

## Global Constraints

Apply the master rules. Active attempts only. One critical event at 5 continuous seconds away; gaps over 30 seconds do not end exams. No unrelated-site injection, false coverage claims or detailed live reports.

## Review Focus

Test pairing replay/spoofing, overlapping focus signals, worker/clock changes, lost acknowledgments/overflow and report isolation.

## Tasks

- [ ] **1. Pair website and extension.**
  - Create apps/extension, narrow permissions, allowed-page bridge, popup/readiness UI and server/monitoring endpoints.
  - Use an authenticated single-use 256-bit challenge bound to student/activity. Validate page origin and extension origin/ID separately; neither alone authenticates.
  - Store token hashes server-side; scoped usable tokens in Chrome session storage. No keys, Google credentials or Tori refresh tokens in extension.
  - **Check:** replay, expiry, wrong account/activity/origin/version and foreign-page messages fail; valid readiness enables atomic start. Tests: pairing.test.ts and Chrome pairing.spec.ts. Unpacked extension ID is public, not a secret.

- [ ] **2. Record departures; prove Chrome behavior.**
  - Add background state/focus reducer and Chrome adapters.
  - Merge tab/window/minimize/other-app signals into one departure; keep brief returns; warn when possible; escalate once at 5 seconds. Persist before delivery.
  - Use elapsed time and clock checks. Reconcile ambiguous window focus after 250 ms without moving the observed departure time.
  - **Check:** 4,999 ms is brief; 5,000 ms is critical; overlapping signals do not duplicate. Test suspension, sleep, refresh, browser exit and denied notifications in real Chrome with DevTools closed. Alarms cannot supply precise five-second timing.

- [ ] **3. Add delivery and recovery.**
  - Add background queue/transport, authenticated event/contact/recovery APIs and 202611190008_monitoring_events.sql.
  - Validate typed events, binding, IDs/sequences and minimal payloads. Deduplicate retries; explicitly record overflow/loss.
  - Keep latest contact, not every heartbeat. Separate transport gaps, recovered observations and unknown coverage. Restart/sleep cannot become invented continuous observation.
  - **Check:** duplicate/lost acknowledgments, out-of-order batches, overflow, 30,000/30,001 ms boundary, offline/restart and late uploads. Ended attempts stay ended. Tests: event-queue.test.ts, monitoring-ingest.test.ts and Chrome recovery.spec.ts.

- [ ] **4. Connect the quiz player.**
  - Add student activity/attempt pages and features/attempts readiness, answer controls, autosave, drafts and timer.
  - Start after readiness; refresh resumes. Show saved/unsaved status and server-based countdown. Offline expiry preserves server submission plus separate recovered draft.
  - Owl awake/asleep status includes text; interruption keeps owl awake with a warning. Submit ends monitoring; untimed stop explains incomplete/attempt use.
  - **Check:** teacher creates → student joins/takes/submits → teacher reviews/releases → student sees grade. Include retake, blanks and offline expiry. Tests: exam.spec.ts and Chrome complete-quiz.spec.ts.

- [ ] **5. Add reports and teacher closure.**
  - Add private completed-report route/pages and connection-only active lists.
  - Include attempt/timing, stop reason, submission, departures, critical events, gaps/recovery, warning attempts, grading and retention notes.
  - Owning teacher only, after monitoring ends. Reuse Stage 2 closure; no cheating verdicts.
  - **Check:** active/student/other-teacher access fails; closure releases report; submitted outcomes survive races; gaps alone never mean incomplete. Tests: reports.test.ts and reports.spec.ts.

## Initial protocol budgets

| Setting | Proposed value |
| --- | --- |
| Challenge/provisional credential | 60 seconds; readiness contact within 20 seconds |
| Monitoring credential | 15 minutes; active renewal; authenticated re-pair after expiry/restart |
| Active heartbeat | Best effort every 10 seconds; interruption strictly over 30 seconds |
| Batch / local queue | 100 events or 64 KiB / 5,000 events or 5 MiB |
| Ingestion / retry | 12 batches/minute/session with bounded bursts / 1,2,4,8,16,30 seconds plus jitter |
| Late recovery | Same authenticated student/attempt; within 24 hours after end; cannot alter submission/deadline |

## Handoff

Add 202611190007_monitoring_protocol.sql before event storage. Document pairing, permissions, stable unpacked ID, installation, event schemas and real Chrome evidence.

Persist only target binding/state and minimal queued events in trusted local storage. Clear acknowledged/expired data and another user's state on shared-device logout/re-pair.

**Done when:** a complete built-in exam and recovery cases work in real Chrome. Resolve browser limitations before any pilot; unit tests alone are insufficient.
