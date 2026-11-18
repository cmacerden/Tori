# Tori Stage 4: Google Forms Implementation Plan

> **For agentic workers:** Use superpowers:subagent-driven-development or superpowers:executing-plans. Track tasks with checkboxes.

**Goal:** Add untimed Forms monitoring with verified identity and honest submission status.

**Architecture:** Authorized server calls validate Forms and baseline old responses. Stopping ends monitoring immediately; durable jobs verify submission for two minutes.

**Tech Stack:** Existing app/extension, Google OAuth/Forms REST API and Supabase jobs.

**Spec:** [Approved design](../specs/2026-11-18-tori-design.md); [master rules](2026-11-19-tori-implementation.md). Requires Stage 3.

## Global Constraints

Apply the master rules. Forms owns submission/grading. Require verified respondent email matching Tori. API errors or empty lists alone never prove non-submission.

## Review Focus

Test unsafe links, mismatched email, edited historical responses, expired credentials/API delays and response reuse.

## Tasks

- [ ] **1. Connect Google and validate Forms.**
  - Add server/forms OAuth, encrypted private credentials, metadata client/setup UI and 202611190009_google_connections.sql.
  - Request only forms.body.readonly and forms.responses.readonly. Validate callback state, owner and redirects; Tori login remains separate.
  - Verify respondent link/API form ID correspondence, response access and VERIFIED email collection. Safely resolve supported Google short links; reject unsafe redirects.
  - **Check:** link-only, wrong form, self-entered email, missing access, credential exposure and OAuth replay fail. Test: forms-setup.test.ts. Confirm consent/test-user availability before pilot.

- [ ] **2. Baseline before starting.**
  - Add baseline/start services, preflight route and 202611190010_forms_attempts.sql.
  - Read required response pages; retain only matching student's old IDs/timestamps. Preflight binds student/activity/form/email and expires after 30 seconds.
  - Atomic start consumes preflight/readiness, sets no deadline and binds the exact respondent tab. Keep provider calls outside database locks.
  - **Check:** failed preflight consumes no attempt; stale/wrong/reused preflight fails; concurrent starts resume one attempt; pagination/pre-start responses cannot falsely confirm. Test: forms-start.test.ts.

- [ ] **3. Verify after stop; support review.**
  - Add stop/verify/review services and 202611190011_forms_verification.sql.
  - Stop/teacher closure ends monitoring, releases reservation and queues checks atomically. Preserve confirmed/pending status.
  - Confirm new, unused matching responses first submitted during the attempt. An edited old response is not a retake; use createTime as well as lastSubmittedTime.
  - Retry at stop +0,10,30,60,90,120 seconds. Unresolved after two minutes means unconfirmed/teacher review. Reliable evidence may establish incomplete; absence/errors cannot.
  - Use leased jobs, unique form/response claims and protected scheduler. Overdue jobs cannot extend the retry window. Audit teacher decisions separately from API confirmation.
  - **Check:** delays, expired tokens, 429/5xx, historical edits, duplicate claims, worker restart and closure. Tests: forms-match.test.ts and forms-verification.test.ts.

- [ ] **4. Build student and teacher flows.**
  - Add features/forms session/status/review panels; extend target resolver and completed reports.
  - Explain: submit in Google, then stop Tori. No Tori countdown, Form-submit button or imported grade.
  - Track only validated target routes; refresh/sections preserve binding. Unknown sign-in coverage stays unknown.
  - **Check:** real authorized synthetic Form, success/blocked submission, wrong account, old edit, retake, expired token and closure. Tests: forms.spec.ts and Chrome forms.spec.ts. Mocks alone are insufficient.

## Handoff

Keep response IDs/times/email server-side; do not store answers/scores. Maintain separate pending/confirmed/incomplete/unconfirmed states. Verification never restarts monitoring.

Document OAuth, identity, baseline/reuse rules and durable retry setup. Check official [settings](https://developers.google.com/workspace/forms/api/reference/rest/v1/forms#FormSettings), [response metadata](https://developers.google.com/workspace/forms/api/reference/rest/v1/forms.responses) and [listing/scopes](https://developers.google.com/workspace/forms/api/reference/rest/v1/forms.responses/list). Email matching happens server-side.

**Done when:** both exam types work with private reports and explicit uncertainty. Stage 5 establishes hosted readiness/capacity.
