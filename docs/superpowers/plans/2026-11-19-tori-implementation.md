# Tori Version 1 Implementation Plan

> **For agentic workers:** Use superpowers:subagent-driven-development or superpowers:executing-plans. Track tasks with checkboxes.

**Goal:** Build Tori, then validate a free 30-student pilot.

**Architecture:** One website/server, one database and one required Chrome extension.

**Tech Stack:** Next.js App Router, TypeScript, Tailwind CSS, Supabase Auth/PostgreSQL and Chrome Manifest V3. Pin versions during setup.

**Spec:** [Approved design](../specs/2026-11-18-tori-design.md), [architecture](../../architecture.md) and [UI direction](../../ui-design.md).

## Starting point

The plan began with documentation and a static welcome preview. Foundation source, tests and hosted Supabase configuration now exist; full hosted database verification is pending. Git preserves the existing GitHub main history. The preview is unchanged.

## Build in this order

| Stage | Main work | Result |
| --- | --- | --- |
| 1 | [Foundation](2026-11-19-tori-p01-foundation.md) | Verified accounts, dashboards, classes and enrollment. |
| 2 | [Built-in exams](2026-11-19-tori-p02-built-in-exams.md) | Quiz builder, attempts, deadlines, grading and release. |
| 3 | [Chrome monitoring](2026-11-19-tori-p03-monitoring.md) | Required extension, quiz player, recovery and reports. First complete built-in exam. |
| 4 | [Google Forms](2026-11-19-tori-p04-google-forms.md) | Untimed monitoring, submission verification and review. |
| 5 | [Pilot readiness](2026-11-19-tori-p05-pilot.md) | Retention, free deployment checks, guides and 30-student testing. |

Stage 2 keeps monitored starts guarded until Stage 3. No production extension bypass.

## Global Constraints

- Verified Student/Teacher accounts; server authorization plus RLS; strict ownership/isolation.
- One active attempt per student/activity; atomic starts, server deadlines and idempotent finalization.
- Six question types; frozen grading context; pending is not zero; highest finalized score; teacher-controlled release.
- Critical departure at **5 continuous seconds**. Interruption strictly **over 30 seconds**; exam continues. Missing contact stays uncertain.
- Reports after monitoring ends, for the owning teacher. Teacher closure preserves submission and records **Unclosed session** only when applicable.
- Forms: untimed; no Tori submission/editing/grading; verified email; exclude old/reused responses; **2-minute** retry, then review.
- No webcam/audio/recording/history/other-app content. Keep secrets server-side. Details expire after **90 days**; grades/attempts remain until class deletion.
- Free tiers only; no trials, paid domains or automatic upgrades.

## Review Focus

Test cross-user access, concurrent transitions, offline/worker recovery, hidden grades and uncertain Forms responses.

## How to execute

- Each task: failing behavioral test → implement → passing checks → focused commit.
- Use apps/web, apps/extension, packages/contracts and versioned SQL migrations.
- Create actual scripts/setup/contracts during implementation; update README and AGENTS.md. Planned commands do not exist yet.
- Use synthetic data. Verify real Chrome behavior, free email/hosting/jobs, deletion/restore and measured capacity before a pilot.

Stage 1 remains open for password recovery. The user chose to resume Stage 2; Task 1 is checked and Task 2 is in progress. See [current progress](../../implementation-progress.md) before continuing.
