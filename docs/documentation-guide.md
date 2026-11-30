# Tori documentation guide

Updated: 2026-11-19 (Asia/Singapore).

## Reading order and authority

1. [Project overview](../README.md): identity, status, and entry points.
2. [Approved version 1 design](superpowers/specs/2026-11-18-tori-design.md): product scope, behavior, and approved defaults.
3. [System architecture](architecture.md): proposed technical structure implementing that design.
4. [Agent guidance](../AGENTS.md): working rules for automated contributors.
5. [Product decision history](tori-decisions.md): discovery context; consult the newer approved design where it resolves earlier open questions.
6. [Version 1 implementation plan](superpowers/plans/2026-11-19-tori-implementation.md): inspected starting state, proposed file ownership/interfaces, and five sequenced executable stage plans. Technical planning choices do not expand product scope or establish implementation evidence.

The architecture is a documentation deliverable, not evidence of a running system. New technical proposals are labeled. Foundation setup, data/API/security notes and the first ADR now exist; the remaining entries below are proposed destinations.

The workspace also has a [standalone welcome-page preview](../welcome-site/README.md). It is a static visual reference with no connected account or exam features. Its hosting manifest does not establish application deployment readiness. The implementation plans preserve this preview and build the real application separately.

## Recommended documentation

Create these alongside the implementation work they support. Avoid empty placeholder files and duplicated rules.

| Priority | Suggested document | What it should contain | When to write it |
| --- | --- | --- | --- |
| 1 | `docs/data-model.md` | ERD, columns/types, constraints, indexes, immutable quiz context, ownership, deletion rules, retention, and access matrix for each table. | Before schema migrations and RLS policies. |
| 1 | `docs/api-contracts.md` | Website/extension endpoints, request/response schemas, authorization, errors, idempotency, limits, and protocol versioning. | Before website/extension integration. |
| 1 | `docs/monitoring-protocol.md` | Pairing, attempt/tab binding, event schema, deduplication, departure/gap state machines, heartbeat choice, local queues, recovery, late uploads, and clock anomalies. | Before building the extension. |
| 1 | `docs/security-and-privacy.md` | Threat model, RLS matrix, credential lifecycle, data minimization, student notice, deletion/export handling, and unresolved institutional requirements. | Before handling real accounts or monitoring data. |
| 1 | `docs/development.md` | Verified prerequisites, pinned runtime/package manager, local services/email, setup commands, synthetic seed data, migrations, environment-variable names, and troubleshooting. | During scaffolding; link actual commands from the root README. |
| 2 | `docs/google-forms-integration.md` | OAuth scopes/token lifecycle, eligible forms, verified email mapping, historical response baseline, retries, edits/retakes, response reuse prevention, and teacher review. | Before publishing Forms activities. |
| 2 | `docs/grading-rules.md` | Question data shapes, answer normalization, points, manual holds, unanswered items, finalization, highest-score selection, and grade release examples. | Before grading implementation. |
| 2 | `docs/testing.md` | Unit/integration/browser checks, role isolation, concurrency/deadlines, failure recovery, Forms scenarios, synthetic fixtures, and pass/fail criteria for a 30-student load test. | With the first tested vertical slice; finish before pilot use. |
| 2 | `docs/deployment-runbook.md` | Hosting eligibility, free-tier checks, SMTP/OAuth setup, secrets, jobs, extension installation/update, backup/restore, rollback, quota alerts, and exam-day readiness. | Before a hosted pilot. |
| 3 | `docs/user-guides/teacher.md` and `docs/user-guides/student.md` | Actual class/exam flows, extension readiness, permission checks, status meanings, interruptions, and review/support steps. | Once the flows can be demonstrated. |
| 3 | `docs/adr/README.md` and numbered ADRs | Technical decision status, context, options, choice, consequences, evidence, and superseding decisions. | When making the first substantial implementation choice. |
| 3 | `docs/roadmap.md` | Small delivery milestones, dependencies, definition of done, and clearly deferred features. | When implementation work is sequenced. |

The first four specifications provide the most value before parallel website and extension work. Setup documentation should grow with real commands. Testing and deployment evidence are required before a real exam pilot.

## Keeping the documents organized

- **Product behavior:** maintain the approved design and decision history. Record changes with a date and approval status rather than silently rewriting prior decisions.
- **Technical structure:** maintain `architecture.md`; move endpoint and table detail into the contracts/data-model documents when created and link them back.
- **Implementation evidence:** keep migrations, executable schemas, test results, and measured capacity claims aligned with the written documentation. Where possible, generate reference details from code.
- **Operations:** record actionable setup/recovery instructions in the runbooks, with the date/provider conditions last verified. Do not store secrets or identifiable student data.
- **Responsibility:** the contributor changing a behavior updates its authoritative document in the same change. Assign a named maintainer when the team is formed; none is designated yet.

Use short descriptive filenames, relative links, a status/date for design documents, and explicit **approved**, **proposed**, **implemented**, or **verified** wording. For ADRs, use sequential identifiers such as `0001-extension-pairing.md`; an ADR records a technical choice and does not grant approval for new product scope.

## Foundation documents

- [Implementation progress](implementation-progress.md)
- [Development setup and checks](development.md)
- [Data model and access](data-model.md)
- [Server contracts](api-contracts.md)
- [Security and privacy](security-and-privacy.md)
- [ADR 0001](adr/0001-foundation.md)
- [Monitoring protocol and current extension boundaries](monitoring-protocol.md)
- [Hosted authenticated pairing check](hosted-pairing-check.md)
- [Gated built-in exam player](exam-player.md)

These describe source boundaries; pending live checks are listed in the progress document.
