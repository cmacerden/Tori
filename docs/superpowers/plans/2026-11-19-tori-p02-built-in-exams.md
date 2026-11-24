# Tori Stage 2: Built-in Exams Implementation Plan

> **For agentic workers:** Use superpowers:subagent-driven-development or superpowers:executing-plans. Track tasks with checkboxes.

**Goal:** Build quiz authoring, reliable attempts, grading and score release.

**Architecture:** Separate public questions from private keys. Database transactions control reservations, saves and finalization.

**Tech Stack:** Stage 1 toolchain, Supabase, Zod, Vitest and Playwright.

**Spec:** [Approved design](../specs/2026-11-18-tori-design.md); [master rules](2026-11-19-tori-implementation.md). Requires Stage 1.

## Global Constraints

Apply the master rules. Six question types; all-or-nothing objective grading; pending is not zero; frozen grading context after first start; server deadlines; highest finalized score; manual release. Real starts require Stage 3 readiness.

## Review Focus

Test grading edge cases, key leaks, concurrent starts, deadline/save/submit/close races and hidden retake scores.

## Tasks

- [x] **1. Define questions and grading.**
  - Add safe quiz/attempt/grade contracts and private server/grading modules.
  - Support multiple choice, true/false, short text, long text, fill-in blanks and matching.
  - Nontext defaults to 1 point; text points must be set. Short text/blanks ignore case and extra whitespace; punctuation/accents matter. Multiple blanks/matching earn full points only when entirely correct.
  - Manual/held points stay pending. Ungraded questions do not affect totals. Blank objective answers earn zero; blank manual answers remain reviewable.
  - **Check:** grading.test.ts covers all types, normalization, bad IDs and pending totals. Use integer hundredths internally; all-ungraded quizzes show no numeric percentage.

- [x] **2. Build authoring and publication.**
  - Add server/quizzes, features/quizzes, teacher pages and 202611190003_quizzes.sql.
  - Include sections, theme, target/actual item count, whole-quiz timer, points, holds and attempt limits.
  - Publish public/private snapshots atomically. First start freezes questions/keys/points; copy for a new version. Closing blocks new starts while existing attempts continue.
  - **Check:** publication.test.ts and quiz-builder.spec.ts cover mixed types, invalid drafts, ownership, key leaks and post-start edits.

- [x] **3. Reserve attempts atomically.**
  - Add server/attempts/start.ts and 202611190004_attempts_and_pairing.sql.
  - Validate access, allowance and readiness under a database lock. Set server start/deadline; create one monitoring session.
  - Reconnect resumes the same attempt, even after activity closure. Block student removal while class attempts are active.
  - **Check:** 10 simultaneous starts at limit 1 produce one attempt; wrong/stale readiness fails; each student gets full duration; start/republish races preserve context. Test: attempt-start.test.ts. Fake readiness exists only in local test fixtures.

- [ ] **4. Save and finalize safely.**
  - Add revisioned save, submit, untimed stop, recovered-draft and teacher-close APIs; 202611190005_answer_finalization.sql.
  - One locked transition handles submission, timeout and closure. Reject edits at/after deadline even when jobs run late. Finalize saved answers including blanks.
  - Keep late drafts separate for explicit review. Untimed stop/teacher-ended unsubmitted work is incomplete without auto-grading. Reject timed student-stop requests.
  - Closure revokes credentials, releases reservation and records Unclosed session only when monitoring was still active. Preserve submitted outcomes; reconcile elapsed deadlines as timeout first.
  - **Check:** stale saves, forged clocks, duplicates, races, no-browser expiry and late recovery. Tests: attempt-finalization.test.ts and jobs.test.ts. Initial deadline job: leased batches of 100 every minute.

- [ ] **5. Add review and release.**
  - Add server/grading review/release, teacher review/student grade pages and 202611190006_grading_release.sql.
  - Audit bounded manual adjustments and held-point confirmation. Preserve submitted answers/denominator; detect conflicting reviews.
  - Teacher sees highest finalized score; student sees released finalized scores only. Editing a released grade requires re-release.
  - **Check:** released 7/10 plus pending/unreleased 9/10 still shows 7; release shows 9; lower retakes do not reduce highest; no finalized score stays pending. Tests: grade-release.test.ts and grading.spec.ts.

## Handoff

Produce safe question/answer schemas, start/save/finalize/close services and released score projections. Keep completion, monitoring, connectivity, grading and release separate.

Readiness binds student/activity to a server-validated connection: contact within 20 seconds, provisional expiry 60 seconds. Stage 3 issues it. Document contracts, migrations and grading rules.

**Done when:** authoring/review and transaction/RLS tests pass. Stage 3 connects the real quiz player and monitored starts.
