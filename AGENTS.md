# Guidance for contributors and agents

## Purpose and current state

Tori is a teacher/student online exam system with behavior monitoring through a required Chrome extension. Read this file before changing the workspace.

As of 2026-11-30, foundation and P02 Tasks 1–5 are implemented in apps/web, packages/contracts and supabase/migrations: accounts/classes, quiz authoring, guarded attempt/finalization services and teacher review/student released-grade pages. Stage 3 Tasks 1–3 remain partial on `monitoring`: pairing, private focus observation, active ingestion/transport gaps, automatic Chrome upload/ack/retry, scoped overflow reporting, active credential renewal and authenticated after-end recovery exist. The user confirmed hosted monitoring migrations/rollback checks and a controlled Chrome after-end recovery happy path with drained queue and unchanged submission/contact; the three recovery fixtures were cleaned up at zero classes/activities/attempts. Complete authenticated Chrome start/negatives remain unverified. Actual notification denial passed in agent-run installed Chrome using a disposable profile's notifier preference; this is not a manually denied prompt or hosted exam, and Task 2 remains unchecked. Task 4 player source is implemented; `studentPlayerEnabled` was enabled on 2026-11-30 at the user's explicit direction for a testing deployment after the hosted development migration `202611290001_quiz_player.sql`, the quiz-player rollback fixture, five compatibility reruns and the authenticated teacher/student journey passed. Do not reapply that migration. Read docs/exam-player.md; enablement does not mark Task 4 complete, and the remaining authenticated Chrome start/negative and monitoring overflow/renewal gates are still unverified. Re-closing the gate requires user direction. Reports remain pending. Build with `npm run build:extension`; read docs/monitoring-protocol.md before extending monitoring. Only the existing server-only monitoring client may use the elevated key. Use hosted Supabase through its web dashboard; Docker is not required. Stage 2 hosted isolation/concurrency probes and focused authenticated Chrome checks passed. Password recovery remains broken: email arrives, but the link opens Login rather than the new-password form. Keep P01 Task 2 unchecked and local test safety guards intact. The original welcome-site preview is preserved. Inspect the tree and docs/implementation-progress.md before continuing.

## Read first

1. [Documentation guide](docs/documentation-guide.md).
2. [Approved version 1 design](docs/superpowers/specs/2026-11-18-tori-design.md).
3. [Architecture](docs/architecture.md).
4. [Decision history](docs/tori-decisions.md), when background is needed.
5. [Implementation plan](docs/superpowers/plans/2026-11-19-tori-implementation.md) and the stage plan being executed. All steps are proposed and unchecked until implementation evidence exists; planned commands are not current workspace commands.

The approved design governs product behavior. The architecture supplies proposed implementation structure; it does not expand approved scope. The older decision summary contains discovery questions that the approved design has already resolved. Follow the approved design on those points.

Keep explicit user instructions and applicable higher-priority instructions in effect. For unresolved product conflicts, explain the specific conflict and obtain direction before making the dependent change. Routine implementation details can be settled within the approved scope and documented as technical decisions.

## Approved boundaries

- Target laptop Google Chrome, Manifest V3, and 30 simultaneous students as a capacity target to validate.
- Use Next.js App Router, TypeScript, Tailwind CSS, and Supabase Auth/PostgreSQL. Use the pinned versions in package manifests and lockfile; see docs/development.md.
- Support Student and Teacher roles only. A teacher manages their own classes; teacher self-registration grants no access to another teacher's data.
- Require email verification. Monitoring uses the authenticated Tori identity; Google authorization for Forms responses is separate.
- Class codes enroll immediately. Built-in quizzes support the six approved question types, manual review, grade release, retakes, and the highest finalized score.
- Google Forms sessions are untimed monitoring only. Tori does not submit Forms, edit Forms, or own their grading.
- Do not introduce webcam/microphone capture, screen recording, browsing-history collection, other-application content inspection, automatic cheating verdicts, live detailed reports, or administrator roles as version 1 features.
- Use free tiers only. Do not introduce paid services, paid domains, trial-credit dependencies, or automatic billing upgrades. Recheck current provider conditions before deployment.

## Rules that changes must preserve

### Attempts and grading

- Validate verified identity, role, class ownership/enrollment, publication, and attempt allowance on the server.
- Reserve attempts atomically; allow one active attempt per student/activity. Reconnect resumes the same attempt.
- Set and enforce built-in deadlines on the server. Reject late answer edits even if the deadline reconciliation job runs later.
- Finalize submissions idempotently from server-saved answers. Retain late recovered drafts separately for teacher review; never silently replace submitted answers.
- Keep completion, grading, grade release, monitoring, connectivity, and severity separate.
- Pending manual/held points are not zero. Only finalized scores participate in highest-score grading. Students see scores only under the teacher's release policy.
- Freeze the published grading context after the first attempt starts. Do not change point totals across that activity's attempts.

### Monitoring and Forms

- Bind events to the correct authenticated student, class, activity, attempt, and monitoring session.
- A continuous departure of at least five seconds becomes critical. Brief departures remain recorded. Merge overlapping tab/window signals.
- Connection interruption beyond 30 seconds flags a monitoring gap and allows the exam to continue. It does not independently make work incomplete or prove misconduct.
- Record only observed behavior. Missing updates cannot identify whether the cause was an outage, disabled extension, closed browser, or sleeping laptop.
- Preserve events across recoverable extension worker suspension; distinguish recovered local observations from unknown coverage. Browser events and client timestamps are not tamper-proof.
- Reports become available to the owning teacher after monitoring ends. Active-session connection status is allowed; detailed live reporting is deferred.
- Teacher closure records the critical **Unclosed session** event, preserves known submission status, and releases the active-attempt reservation atomically.
- Forms verification requires authorized response access, verified identity matching, exclusion of historical/reused responses, and separate confirmed/incomplete/unconfirmed outcomes.
- A Forms API failure is not evidence of non-submission. Follow the approved two-minute retry window, then require teacher review.

### Security and privacy

- Keep answer keys, Google provider credentials, and elevated Supabase credentials server-side and inaccessible to students/extensions.
- Apply row-level security and server authorization together. Test teacher ownership and student isolation, including negative cases.
- Never trust client-supplied role, score, deadline, ownership, or attempt state. User-editable metadata must not authorize privileged operations.
- Validate extension pairing against the Tori origin and authenticated attempt. Origin checks alone do not authenticate a client.
- Do not commit secrets, real student data, provider tokens, enrollment codes in use, or identifiable monitoring logs. Use synthetic fixtures.
- Collect only attempt-related events. Follow the approved retention default: detailed events expire after 90 days; attempts/grades remain until class deletion, with summaries and expiry notes retained as appropriate.

## Implementation organization

The web/contracts/Supabase foundation is scaffolded; extension and exam paths in [the architecture](docs/architecture.md#proposed-repository-layout) remain proposed. Keep shared request/event schemas free of server secrets, answer keys, browser-only APIs, and privileged database code.

Store database schema, indexes, transaction functions, and access policies in versioned migrations. Put Google integrations and privileged operations in server-only modules. Validate external input at each trust boundary.

Use focused modules and explicit state transitions. Prefer the smallest change that satisfies the task. Avoid speculative services and features outside the approved version 1 design.

## Verification and handoff

- Track completion in phase plans by changing existing task checkboxes from `[ ]` to `[x]` once all required checks pass. Do not add progress paragraphs or status tables to plan files. Keep partial evidence, test results and commentary in docs/implementation-progress.md or the appropriate progress document. Apply this to every phase.
- In every phase, when asking the user to test, provide a short interactive checklist that lets them report each result and comment. Use the available interactive input tool when possible; if unavailable, provide a numbered reply format and do not rely on unclickable Markdown checkboxes. Record only results the user confirms, distinguishing them from agent-run checks.
- Discover actual scripts from the package manifests when they exist. Do not invent commands or claim checks ran when they did not.
- For documentation changes, check local links, diagram syntax where tooling is available, consistency with the approved design, and clear separation of proposed versus implemented behavior.
- For implementation changes, run applicable type, lint, build, and focused behavior checks available in the repository. Explain any unavailable checks.
- Exercise authorization with separate teacher/student identities; check forbidden access as well as allowed access.
- Verify deadlines, concurrent starts, duplicate events/submissions, offline recovery, grade visibility, Forms uncertainty, and retention when touching those areas.
- Test monitoring in real Chrome, including worker suspension and focus changes; unit tests alone cannot establish browser behavior.
- Measure the 30-student load target before describing it as supported capacity.
- Report what changed, what was verified, remaining limitations, and any supporting documents that need updates.

## Documentation maintenance

Update architecture/contracts when boundaries, data flows, or state transitions change. Keep a single authoritative home for each rule and link to it from summaries. Record substantial technical choices in an ADR once the ADR directory exists; record product scope changes in the product design/decision history with their status.

Add real setup, environment-variable names, migration steps, and runnable checks after scaffolding. Keep credentials out of examples. Never mark a proposal, implementation step, test, or deployment complete without evidence.
