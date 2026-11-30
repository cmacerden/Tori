# Tori system architecture

Updated: 2026-11-29 (Asia/Singapore).

**Status:** Foundation, quiz publication, guarded attempt services, answer finalization and teacher/student grading are implemented and hosted-verified; Docker is not required. Stage 3 pairing/contact, local focus, active delivery/retry, overflow reporting, credential renewal and authenticated after-end recovery exist. The user confirmed hosted rollback checks and a controlled real-Chrome after-end recovery happy path. The [Task 4 player](exam-player.md) is implemented; Student entry was enabled 2026-11-30 by explicit user direction for a testing deployment, while its hosted development migration, player rollback fixture and five compatibility reruns passed (user-confirmed, 2026-11-30). Complete authenticated browser player/start/negative checks remain pending and no capability claim follows from the enablement. Reports, Forms and deployment remain pending. The separate welcome preview is preserved.

**Source of truth:** [Approved version 1 design](superpowers/specs/2026-11-18-tori-design.md).

## 1. System structure

**Build one Next.js website/server, one Chrome extension, and one Supabase database.** Target: 30 simultaneous students, subject to testing. Budget: free tiers only.

```mermaid
flowchart TB
    Teacher["Teacher"] --> Web["Tori website · Next.js + Tailwind"]
    Student["Student · laptop Chrome"] --> Web
    Student --> Extension["Required Chrome extension · Manifest V3"]
    Web --> Auth["Supabase Auth · verified email/password"]
    Auth --> Email["Free verification/reset email delivery"]
    Web --> Server["Next.js server · TypeScript"]
    Extension -->|"Events + latest contact"| Server
    Server --> DB[("Supabase PostgreSQL + RLS")]
    Server -->|"Teacher-authorized response checks"| FormsAPI["Google Forms API"]
    Student --> Form["External Google Forms exam"]
    Jobs["Scheduled server jobs"] --> DB
    Jobs --> FormsAPI
```

| Component | Owns |
| --- | --- |
| Website | Classes, quiz builder/player, grading, released scores, completed-session reports. |
| Server | Authorization, attempt limits, deadlines, submission, grading, monitoring ingestion, Forms checks. |
| Extension | Exam-tab binding, focus signals, warnings, local event queue, reconnect/resume. |
| Database | Records, row-level security (RLS), constraints, atomic state changes, retry jobs. |
| Jobs | Expired attempts, missing-contact gaps, Forms retries, 90-day event cleanup. |

Version 1 has Student and Teacher roles. It excludes webcam/audio/screen capture, browsing-history collection, second-device detection, automatic cheating verdicts, and detailed live reports.

## 2. Website-extension connection

**Pairing/readiness implemented; player integration gated:** authenticate first; bind monitoring to one student, activity, attempt, and session. Exact implemented endpoints, budgets and pending gates live in the [monitoring protocol](monitoring-protocol.md); the server-only capability boundary is recorded in [ADR 0005](adr/0005-monitoring-pairing.md). The gated player keeps readiness and exam controls in the same document/tab. The following sequence describes the full integration, not a hosted-verified enabled player.

```mermaid
sequenceDiagram
    participant Web as Signed-in Tori page
    participant Server as Tori server
    participant Ext as Chrome extension
    Web->>Server: Request one-use pairing challenge
    Server-->>Web: Short-lived challenge bound to student/activity
    Web->>Ext: Pass challenge from allowed Tori origin
    Ext->>Server: Redeem challenge and confirm readiness
    Web->>Server: Start or resume attempt
    Server->>Server: Validate access and bind attempt atomically
    Web->>Ext: Check active contact after reservation
    Ext->>Server: Existing scoped credential contact
    Server-->>Ext: Active attempt context + updated expiry
    Server-->>Web: Attempt ID + safe exam content
```

| Rule | Implementation |
| --- | --- |
| Credentials | Expiring, monitoring-only token; hash stored server-side; usable token in browser-session storage. |
| Recovery | Persist unsent events separately. Re-pair after browser restart; resume the same eligible attempt. |
| Closure | Revoke active credential; allow separately authenticated, bounded uploads of previously observed events. |
| Trust | Validate origin, supported extension identity, user, and attempt. An origin or attempt ID alone is insufficient. |

Token lifetimes, the stable unpacked ID and narrow observation/notification permissions are defined in the protocol. Authenticated recovery delivery and the complete browser start remain pending. Pairing does not make client observations tamper-proof.

## 3. Data relationships

```mermaid
erDiagram
    PROFILES ||--o{ CLASSES : owns
    PROFILES ||--o{ CLASS_MEMBERSHIPS : joins
    CLASSES ||--o{ CLASS_MEMBERSHIPS : contains
    CLASSES ||--o{ EXAM_ACTIVITIES : offers
    QUIZZES o|--o{ EXAM_ACTIVITIES : defines
    QUIZZES ||--o{ QUESTIONS : contains
    EXAM_ACTIVITIES ||--o{ ATTEMPTS : receives
    PROFILES ||--o{ ATTEMPTS : takes
    ATTEMPTS ||--o{ ANSWERS : stores
    ATTEMPTS ||--o{ QUESTION_GRADES : earns
    ATTEMPTS ||--o| MONITORING_SESSIONS : monitors
    MONITORING_SESSIONS ||--o{ MONITORING_EVENTS : records
    MONITORING_SESSIONS ||--o{ CONNECTION_GAPS : tracks
    ATTEMPTS ||--o{ FORM_SUBMISSION_CHECKS : verifies
```

Each activity selects **one** exam type: built-in quiz or Google Form. The diagram is conceptual; migrations must enforce types, ownership, and uniqueness.

| Additional records | Purpose |
| --- | --- |
| `class_invite_codes`, `quiz_sections` | Immediate enrollment using random rotatable codes; organized quiz sections. |
| Private `answer_keys`, `google_connections` | Frozen grading keys; teacher Google credentials. Never accessible to students/extensions. |
| Proposed pairing, retry, audit, recovered-draft records | Scoped connections, durable retries, teacher-action history, late unsynced answers. |

**Database guarantees:** unique membership; one active attempt per student/activity; one answer per attempt/question; unique event IDs per session; no reuse of a Forms response across attempts. Freeze questions/keys/points after the first attempt starts. Protect cross-class references with foreign keys and authorization checks.

## 4. Built-in quiz flow

```mermaid
flowchart TD
    Start["Start / resume"] --> Check["Check verified account, enrollment, publication,<br/>attempt allowance, connected extension"]
    Check --> Reserve["Atomically reserve attempt + monitoring session"]
    Reserve --> Active["Take quiz · autosave answers · monitor behavior"]
    Active -->|"Student submits"| Finalize["Finalize server-saved answers + end monitoring"]
    Active -->|"Server deadline expires"| Finalize
    Finalize --> Grade["Grade objective answers using private frozen keys"]
    Grade --> Pending{"Manual or held points?"}
    Pending -->|"Yes"| Review["Teacher reviews pending points"]
    Review --> Score["Finalize score"]
    Pending -->|"No"| Score
    Score --> Highest["Highest finalized attempt counts"]
    Highest --> Release["Teacher releases grades"]
    Release --> Visible["Student can view released score"]
```

| Situation | Required result |
| --- | --- |
| Timer | Server sets each student's `started_at`/`deadline_at`; jobs finalize expired attempts even with no client. |
| Saves | Reject post-deadline edits; use revisions to prevent stale overwrites; show saved/unsaved status. |
| Duplicate/concurrent requests | Start, submit, expiry, and closure are idempotent; serialize competing transitions. |
| Offline edits after expiry | Keep as separate recovered drafts for explicit teacher adjustment; preserve submitted answers. |
| Student stops an untimed quiz before submission | Incomplete; consumes an attempt. |
| Teacher closes abandoned monitoring | Critical **Unclosed session** event; unsubmitted built-in work becomes incomplete without automatic grading; preserve submitted outcomes. |
| Retake | New attempt/deadline; preserve earlier attempts. Pending manual/held points are not zero. |

Teacher closure atomically ends monitoring and releases the active-attempt reservation. Closing an activity to new starts does not terminate existing attempts.

## 5. Google Forms flow

```mermaid
flowchart TD
    Setup["Teacher adds respondent link + authorizes response access"]
    Setup --> Validate["Validate form access + verified email matching Tori email"]
    Validate --> Start["Start untimed attempt · baseline old responses · bind exam tab"]
    Start --> Exam["Student takes and submits exam in Google Forms"]
    Exam --> Stop["Student manually stops Tori monitoring"]
    Stop --> Verify["Check for new matching response; exclude old/reused responses"]
    Verify --> Result{"Submission confirmed?"}
    Result -->|"Yes"| Confirmed["Record confirmed submission"]
    Result -->|"Unresolved"| Retry["Retry for up to 2 minutes"]
    Retry -->|"Verified"| Confirmed
    Retry -->|"Still unresolved"| Review["Unconfirmed · teacher review required"]
```

**Tori monitors only:** no Forms countdown, auto-submission, grading, or editing. Validate setup before publication. An API error does not prove non-submission. Mark incomplete only with reliable evidence of stopping before submission. Preserve stop/submission timestamps; an edit to an old response is not automatically a retake.

Verification can finish after monitoring ends without reopening it. Teacher closure preserves confirmed/pending submission status. External Form access and retake settings remain under Google's/teacher's control.

## 6. Monitoring rules and recovery

Local focus collection is partially implemented; its active-only binding, durable journal and conservative uncertainty behavior are defined in the [protocol](monitoring-protocol.md#local-focus-observations-task-2-partial) and [ADR 0006](adr/0006-local-focus-observation.md). The [active ingestion backend](monitoring-protocol.md#active-ingestion-and-transport-gaps-task-3-partial) stores observations, closed transport gaps and overflow notices separately; [extension delivery](monitoring-protocol.md#extension-delivery-and-retry-task-3-partial) handles batches, acknowledgements, retry and the separate after-end recovery grant. The gated player derives a connection warning from latest contact without updating it. Hosted player integration remains pending; the diagram is not verification of real observation coverage.

Leaving means activating another tab/window, minimizing the exam window, or focusing another application.

```mermaid
flowchart TD
    subgraph Departure["Exam departure"]
        Leave["Leave exam context"] --> Warn["Persist departure + attempt warning"]
        Warn --> Duration{"Continuous observed absence"}
        Duration -->|"Return before 5 seconds"| Brief["Log brief departure + duration"]
        Duration -->|"At least 5 seconds"| Critical["Record ONE critical departure"]
        Critical --> Return["On return: record time + duration"]
    end
    subgraph Connection["Connection interruption"]
        Lost["Contact interrupted"] --> Reconnect["Retry for 30 seconds; queue locally observed events"]
        Reconnect -->|"Recovered"| Upload["Upload + deduplicate + reconcile coverage"]
        Reconnect -->|"More than 30 seconds"| Gap["Flag Monitoring interrupted; exam continues"]
        Gap -->|"Recovered later"| Upload
    end
```

| Concern | Rule |
| --- | --- |
| Five-second detection | Use elapsed time and merge overlapping signals. Worker suspension can interrupt timing; test in real Chrome. |
| Missing contact | Cause is unknown. Never claim exact extension-disablement time or invented coverage. Built-in timers continue. |
| Event payload | Version, event ID/sequence, attempt/session/connection IDs, type, device time, server receipt time, minimal typed evidence. |
| Event delivery | Durable local queue, bounded batches/rates/storage, acknowledgements, retry deduplication; expose overflow/loss. |
| Recovery | Separate recovered local observations from unknown coverage and transport gaps. Late events cannot reopen attempts or change answers/deadlines. |
| Warnings | Record warning attempts; OS permissions may suppress visibility. No unrelated-site injection. |

**Keep these states separate:** attempt completion, monitoring active/ended, connectivity, event severity, grading pending/finalized, grade release, Forms verification. A critical flag or connection gap does not automatically prove cheating, fail a student, or make work incomplete.

## 7. Security, reports, and operations

| Area | Required boundary |
| --- | --- |
| Access | Server-controlled roles; server authorization + RLS. Teachers access owned classes; students access joined classes, their attempts, and released grades. |
| Private data | Keys, provider tokens, elevated database keys, SMTP/job secrets stay server-side. Privileged operations must explicitly authorize callers. |
| Server operations | Validate inputs for enrollment/publication, start/save/finalize, grading/release, pairing/events, closure, Forms checks. |
| Reports | Owning teacher only, after monitoring ends: identity, attempt, timing, stop reason, submission, departures, critical events, gaps/coverage, verification, grading status. Active lists may show last contact. |
| Retention | Detailed events: 90 days. Preserve summaries/expiry notes; attempts/grades remain until class deletion. Specify deletion of tokens, queues, logs, and exports. |
| Jobs | Bounded batches, leases, deduplication, retry/backoff. Persist work before returning from requests; do not rely on open tabs or long-lived Next.js processes. |
| Operations | Track job failures, queue depth/loss, saves/deadlines, provider errors, email readiness, quotas, extension versions. Redact logs; use synthetic test data. |
| Deployment | Candidate: Vercel Hobby if eligible + Supabase Free + free email delivery; free subdomains; manual unpacked-extension pilot. Recheck terms/quotas before deployment. |

## Proposed repository layout

```text
Tori/
  apps/web/src/
    app/             # Pages and API handlers
    features/        # Classes, quizzes, attempts, grading, reports
    server/          # Authorization, database, Forms, jobs
    components/      # Shared UI
  apps/extension/src/
    background/      # Focus signals, state, queue, recovery
    content/         # Allowed page bridge
    popup/           # Readiness and connection status
  packages/contracts/ # Shared safe request/event schemas
  supabase/migrations/ # Tables, RLS, indexes, transaction functions
  tests/             # Integration, browser, 30-student load tests
  docs/              # Architecture, specifications, guides
  AGENTS.md
  README.md
```

Web/contracts/Supabase paths contain foundation, quiz-authoring/publication, attempts/finalization and review/release source. The [implemented data model](data-model.md), [publication ADR](adr/0003-quiz-publication.md) and [grade-review ADR](adr/0004-grade-review.md) define snapshots, revision conflicts and release boundaries. Objective preparation is an explicit teacher action until the future player/finalization integration invokes grading. Extension pairing, bridge, popup, local journal, active upload/ack/retry, ingestion, credential renewal and after-end recovery exist. Tool versions are pinned in the manifests and lockfile. Keep privileged server code out of client/extension imports.

## 8. Resolve before implementation/pilot

| Before | Resolve or verify |
| --- | --- |
| Schema work | Exact columns, RLS matrix, quiz snapshots, role setup, deletion cascades. |
| Extension integration | Pairing/token/recovery contract, permissions, unpacked ID, heartbeat interval, five-second behavior under suspension. |
| Forms integration | OAuth scopes/consent, verified email mapping, response baseline/retakes, durable two-minute retries. |
| Hosted pilot | Deployment eligibility, free SMTP, scheduler/job execution, quota headroom, extension installation, backup/restore. |
| Real exams | Authorization isolation; grading/release; concurrent start/submit/close; deadlines; offline recovery; focus/sleep/worker behavior; both exam types at 30 simultaneous students. |

Detailed product rules remain in the [approved design](superpowers/specs/2026-11-18-tori-design.md). Next specifications are listed in the [documentation guide](documentation-guide.md#recommended-documentation).

Implementation is sequenced in the [version 1 implementation plan](superpowers/plans/2026-11-19-tori-implementation.md). Its proposed interfaces, numeric storage choices, pairing/recovery budgets, and verification gates must be recorded in their authoritative contracts/ADRs as they are implemented. The plans do not change this architecture's proposed status or verify the capacity target.
