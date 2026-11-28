# Foundation data and access

Status: Foundation, quiz-publication and attempt schemas are implemented and hosted PostgreSQL/RLS checks passed. Task 3 reservation passed the rollback-only single-start/RLS check plus hosted ten-way concurrent-start and start/publication race checks. Task 4 answer save/finalization passed hosted rollback and concurrency checks; pg_cron runs the deadline job every minute. Task 5 question grades, release metadata and revisioned review audit passed the user-run hosted rollback checks and authenticated Chrome suite. Synthetic cleanup was confirmed at zero.

| Table | Purpose | Read | Write |
| --- | --- | --- | --- |
| public.profiles | Immutable role and display name | Verified owner | Verified one-time setup function |
| public.classes | Class identity, name and owner | Owning teacher or enrolled student | Teacher-authorized functions |
| public.class_memberships | Unique class/student enrollment | Owning teacher or that student | Join/remove functions |
| private.class_invite_codes | Unique HMAC-SHA256 digest | No API access | Owned create/rotation |
| private.invite_secret | Database-generated HMAC key | No API access | Initial migration only |
| private.enrollment_rate | Per-account enrollment attempt window | No API access | Join function |
| public.activities | Class-scoped quiz identity, title, state, revision, published-version pointer and first-start marker | Owning verified teacher | Authorized quiz transactions |
| private.quiz_drafts | Incomplete form fields, including teacher-entered answers | Owning verified teacher through draft RPC only | Atomic save/publication |
| public.quiz_versions | Immutable public snapshots, unique activity/revision and activity/version pairs | Owning verified teacher; future student access must bind an attempt | Atomic publication only |
| private.quiz_version_keys | Private keys, one row per immutable version | No table/API access | Atomic publication only |
| private.extension_readiness | One-use student/activity readiness | No table/API access | Stage 3 authenticated pairing RPC; privileged synthetic fixtures |
| private.pairing_challenges | One-use hashed challenge and student/activity/extension binding, 60-second expiry | No table/API access | Student-authorized issuance; service-role-only redemption |
| private.monitoring_credentials | Hashed provisional/active token, readiness and eventual attempt/session binding, expiry/revocation | No table/API access | Service-role-only redemption/contact; atomic start wrapper |
| public.attempts | Reserved version, attempt number and server deadline | Own verified student or owning teacher | Atomic start/future finalization transactions |
| public.monitoring_sessions | One session per attempt and contact state | Own verified student or owning teacher | Atomic start/future monitoring transitions |
| private.monitoring_observations | Minimal focus evidence, receipt time, re-pair and after-end receipt metadata, deduplicated within session | No direct API access | Active ingestion/recovery RPCs |
| private.monitoring_transport_gaps | Closed server contact gaps, separate from focus and completion | No direct API access | Monitoring session trigger |
| private.monitoring_queue_overflow | Maximum locally evicted count per session/report ID; retains the validated source connection and after-end receipt flag | No direct API access | Active ingestion/recovery RPCs |
| private.monitoring_ingest_budget | One per-session batch counter for the current server minute | No direct API access | Active ingestion/recovery RPCs |
| private.monitoring_recovery_grants | One hashed after-end grant per ended attempt, bound to extension/student and capped at 24 hours after effective end | No table/API access | Website registration RPC; service-role recovery upload |
| public.answers | One revisioned answer row per attempt and question | Own verified student or owning teacher | Atomic save transaction only |
| private.recovered_drafts | Late uploads kept apart from submitted answers | No API access | Late save path only |
| private.final_answers | Frozen answer copy taken at the ending transition | No API access | Ending transition only |
| public.monitoring_events | Critical Unclosed session record | Own verified student or owning teacher | Teacher closure only |
| public.question_grades | Per-question grading status, frozen possible points, earned hundredths and review revision | Owning verified teacher only | Teacher-authorized preparation/review RPCs |
| public.grade_releases | Explicit per-attempt release actor/time | Owning teacher or that student | Complete finalized-grade release RPCs |
| public.grade_adjustments | Previous/new manual decision, revision, actor and timestamp | Owning verified teacher only | Bounded revision-checked review transaction |

All tables have RLS. Public tables expose SELECT only; mutations use narrow security-definer functions with an empty search path and explicit authorization. No privileges derive from editable auth metadata.

Setup checks the verified auth record. Concurrent setup inserts one role; changing it fails. Teacher selection grants ownership only over newly created classes.

Class row locks serialize rotation, enrollment and removal. Join rechecks the digest after acquiring the lock. Membership has a composite primary key; repeated joins are harmless. More than 10 join requests per account per minute returns the same unavailable result as an invalid code. Invalid requests commit the rate counter.

Codes contain 16 cryptographically random bytes (128 bits), encoded as 22 URL-safe characters. PostgreSQL generates the code and stores only its keyed digest, using the private database key. Clients submit plaintext codes to join; digests are never accepted as credentials. Plaintext appears once in the owning teacher's action response; it is never put in URLs, logs, shared contracts or persistent browser storage.

Profile deletion cascades private rate records; class deletion cascades memberships/codes. Profiles owning classes cannot be deleted through a dangling foreign key. User/class deletion UX and full retention are Stage 5 work.

Class deletion cascades activities, drafts, versions and keys. The activity's composite version foreign key prevents a pointer to another activity's snapshot; it is deferred to support the publication transaction and class deletion. Quiz versions retain all section/settings/question data and public points in integer hundredths. Private keys carry held/ungraded flags and grading answers. Grade release is manual under the approved design.

Saving an incomplete draft does not change an existing publication. Publishing validates all question/key shapes and writes the draft, version, key and current pointer atomically. Expected revisions reject stale writes with `PT409`. The class-then-activity lock order must also govern future starts. After `first_started_at` is set, saving and publishing fail; copy creates a fresh draft. Closing is idempotent and preserves the publication. See [ADR 0003](adr/0003-quiz-publication.md).

The Task 3 migration implements `private.extension_readiness` as a one-use record bound to student and activity, with contact within 20 seconds and expiry within 60 seconds. `public.start_quiz_attempt` locks class then activity, validates the stored student role and membership, consumes current readiness, reserves the published version and server timestamp/deadline, and creates one monitoring session. Its resume path uses the original version and deadline even after closure. A partial unique index permits one active attempt per student/activity. `remove_class_student` rejects removal with an active class attempt. Hosted single-start/RLS, ten-way concurrent-start and start/publication race checks passed for Stage 2. Students cannot fetch version rows directly; the start RPC returns only the reserved public snapshot.

Stage 3 migration `202611190007_monitoring_protocol.sql` adds the challenge/readiness issuer, hashes and scoped credentials. It moves the tested reservation implementation into a non-callable private function and wraps it with the unchanged public signature/response to bind/revoke credentials atomically. Both new tables are private, RLS-enabled and inaccessible directly even to the API service role; only narrow functions write them. Profile/activity deletion cascades challenge/credential rows; credentials also cascade with readiness/attempt/session deletion. The user confirmed the migration, pairing rollback fixture and existing reservation/finalization rollback fixtures passed. HTTP/extension integration and post-wrapper concurrency probes remain pending. Token lifecycle and cleanup limitations live in the [monitoring protocol](monitoring-protocol.md).

Stage 3 migration `202611190008_monitoring_events.sql` adds private focus observations, transport gaps, queue overflow and an ingestion counter. All cascade with session deletion and are inaccessible directly even to the service role. Observations and overflow notices carry `received_after_end` so late recovery stays distinguishable from active receipt. Automated detail expiry and report summaries remain pending; do not use this increment to collect real student observations. See the [ingestion protocol](monitoring-protocol.md#active-ingestion-and-transport-gaps-task-3-partial).

Migration `202611190009_monitoring_renewal.sql` wraps the existing contact function without changing its public RPC signature. It renews only `private.monitoring_credentials.expires_at` after successful locked active contact; the token hash, binding and attempt deadline remain unchanged.

Migration `202611190010_monitoring_recovery.sql` adds one private hashed grant per ended attempt. The verified student's website session can register a hash for up to 20 candidate attempts; the RPC selects an ended attempt owned by that student, paired with the configured extension, and within 24 hours of the effective end. Registration and upload both use class-then-attempt/session locks and recheck identity, membership, ended state and the window. The grant lasts at most 15 minutes and never past the 24-hour cutoff. Upload stores only observations at or before the effective end, marks them `received_after_end`, and cannot update contact, deadlines, submission, answers, completion or grades or reopen the attempt. Grants cascade with attempt deletion.

The Task 4 migration adds revisioned saves and one ending transition. `save_answers` locks the attempt, refuses edits at or after the database clock's deadline by writing them to `private.recovered_drafts` instead, rejects stale revisions with `PT409`, and validates each answer against the reserved public snapshot. `submit_attempt` and `teacher_close_attempt` lock class then attempt, copy the saved answers into `private.final_answers`, end monitoring, and return an already-final state unchanged. A timed attempt rejects student stop. Teacher closure records one critical Unclosed session event only while monitoring was still active. `reconcile_deadlines` finalizes elapsed attempts as timeouts in leased batches of 100 and is executable only by the owner/service role, because EXECUTE is withheld from `authenticated`; a pg_cron schedule calls it every minute.

Task 5 uses class-then-attempt locks for grade preparation, review and release. Preparation requires exactly the published question IDs and possible points and inserts only missing rows. Manual decisions advance a question revision and append audit history atomically; stale revisions return `PT409`. Editing invalidates the entire attempt's release. Release requires every question to be finalized/excluded, with the frozen denominator. Students read only their own highest released total through `student_grades()`, never raw grading rows. Class deletion cascades grades, releases and their audit history. See [grading rules](grading-rules.md) and [ADR 0004](adr/0004-grade-review.md).
