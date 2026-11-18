# Tori Stage 1: Foundation Implementation Plan

> **For agentic workers:** Use superpowers:subagent-driven-development or superpowers:executing-plans. Track tasks with checkboxes.

**Goal:** Make local setup, verified accounts, classes and enrollment work.

**Architecture:** Next.js with Supabase Auth/PostgreSQL. Server checks and RLS both enforce access.

**Tech Stack:** Next.js, TypeScript, Tailwind and Supabase; proposed npm workspaces, Zod, Vitest and Playwright. Pin versions during setup.

**Spec:** [Approved design](../specs/2026-11-18-tori-design.md); [master rules](2026-11-19-tori-implementation.md).

## Global Constraints

Apply the master rules. Require verified email, one immutable Student/Teacher role, teacher ownership, immediate enrollment and free services. Preserve the welcome preview.

## Review Focus

Test forged roles, concurrent role setup, cross-teacher access, invalid/rotated codes and empty dashboards.

## Tasks

- [x] **1. Set up the workspace.**
  - Create apps/web, packages/contracts, local Supabase, test runners, root scripts and lockfile. Inspect existing Git first.
  - Build the public page with Log in/Create account links, approved colors and compact owl.
  - Add secret/build ignores, an environment-variable example, synthetic fixtures and protection against wiping nonlocal databases.
  - **Check:** clean install, public-page test, typecheck, lint and build. Document actual versions, commands, local email inbox and prerequisites.

- [ ] **2. Add verified accounts.**
  - Build registration, verification, login/logout and password reset.
  - Add server/auth guards, auth schemas and 202611190001_identity.sql.
  - Assign the selected role once through authenticated setup. Editable metadata cannot grant privileges. Reject unsafe redirects and protect authenticated mutations.
  - **Check:** unverified/forged-role requests fail; concurrent setup assigns one role; teacher/student data and routes stay isolated. Tests: auth.test.ts and auth.spec.ts.

- [ ] **3. Add classes and enrollment.**
  - Add server/classes, class/enrollment APIs and 202611190002_classes.sql.
  - Teachers create/edit owned classes, rotate codes and remove students. Valid codes enroll immediately; repeat enrollment is harmless.
  - Use cryptographic codes with at least 128 random bits, keyed-digest storage and rate limits. Never log codes.
  - **Check:** ownership, student roster restrictions, rotated/invalid codes and concurrent enrollment. Stage 2 blocks removal during active attempts. Test: classes.test.ts.

- [ ] **4. Build role dashboards.**
  - Add teacher/student layouts, class pages and features/classes forms/cards.
  - Teacher: welcoming overview and owned classes. Student: available exams, classes and prominent Join a class.
  - Include real counts, useful empty/error states, keyboard focus and readable contrast. No full-body dashboard mascot.
  - **Check:** create/join/rotate/remove flows, forbidden URLs, long names, multiple exams, keyboard use and 200% zoom. Test: classes.spec.ts.

## Handoff

Produce verified actor guards, enrollment/ownership services and safe API response schemas. Never return private credentials.

Use separate teacherA, teacherB, studentA, studentB and unverified fixtures. Document setup, data/access rules, API contracts, privacy and toolchain choices.

**Done when:** fresh local setup, verification, class creation and isolated enrollment pass. Exams and hosted email are not ready yet.

## Execution status

Task 1 checks passed: clean install, 30 unit checks, five Chrome checks, typecheck, lint and build. The original welcome site is the homepage, linked to /login.

Tasks 2–4 have source code but remain unchecked: live Supabase, verification/reset email, RLS/concurrency and authenticated class/accessibility flows still require Docker.