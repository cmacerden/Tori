# Foundation server contracts

P02 authoring: the owning verified teacher posts fields to `updateQuiz` at `/teacher/classes/[id]/quizzes/new` or `/teacher/classes/[id]/quizzes/[quizId]`. Each request rechecks verified identity, stored Teacher role and class ownership. `preview` validates all questions/keys and returns only the public snapshot; answer controls are interactive but do not save or grade preview answers. `save` stores incomplete draft fields privately. `publish` validates and atomically saves the draft plus public/private snapshots. A successful save returns only ID, revision, a saved-page link and a message; publication may also return a public preview. Failure preserves the editor's entries and shows feedback.

Status (2026-11-30): Foundation, quiz-publication and answer save/finalization behavior implemented. The Stage 2 reservation RPC passed hosted single-start/RLS, ten-way concurrent-start and start/publication race checks. The Stage 2 answer/finalization RPCs passed hosted rollback and concurrency checks; pg_cron schedules the deadline job every minute. Teacher review/student released-grade behavior passed user-run hosted rollback checks and the authenticated Chrome suite. Stage 3 pairing/readiness, active upload/ack/retry and authenticated after-end recovery exist; a controlled hosted Chrome recovery happy path is user-confirmed. The Task 4 player is implemented; its hosted development migration, player rollback fixture and five compatibility reruns passed (user-confirmed). Student entry was enabled 2026-11-30 by explicit user direction for a testing deployment. Complete authenticated browser player/start/negative checks remain pending and are not implied by enablement.

Forms use Next.js Server Actions with its origin/CSRF protection. Every authenticated action obtains a verified user from Supabase Auth, then reads the stored profile role; RLS remains a second boundary.

| Action | Inputs | Result |
| --- | --- | --- |
| register/login | Validated email/password; registration also name/role | Verification guidance or safe redirect |
| setupProfile | Name, selected Student/Teacher role | One immutable server-stored profile |
| requestReset/resetPassword | Email / new password | Generic request acknowledgement / login redirect |
| createClass | Class name | Class ID and one-time plaintext code |
| rotateCode | Owned class UUID | Replacement one-time code |
| joinClass | 22-character code | Joined class redirect or generic unavailable message |
| editClass/removeStudent | Owned class UUID; name/student UUID | Class redirect or safe error |
| updateQuiz | Bound class UUID; quiz UUID, expected revision, intent and bounded form fields | Public preview, save acknowledgement or safe error |
| manageQuiz | Bound class/quiz UUIDs; copy or close intent, revision for close | Fresh draft redirect or close result |
| saveAnswers | Attempt UUID, expected revision, bounded answer map | New revision, server save time, late flag |
| finalizeAttempt | Attempt UUID, submit or untimed-stop intent | Ending state plus monitoring/complete flags |
| closeAttempt | Attempt UUID, activity revision | Ending state and closure result |
| reconcileDeadlines | Batch size, at most 100 | Reconciled and remaining counts |
| reviewGrade | Bound class/quiz UUIDs; prepare, confirm, adjust, release or release_all intent; attempt/question and expected question revision for edits | Safe acknowledgement or reload/error message |

Class names are trimmed, 1–120 characters. Passwords are 12–128 characters. Email, roles and UUIDs are validated. Role setup metadata is a convenience default only and never authorizes access.

`GET /auth/callback` exchanges a PKCE code and redirects to a validated local path. No external, backslash, control-character or encoded redirect is accepted.

Teacher class projections contain ID/name/creation time. Rosters return only student ID/display name to the owning teacher. Students see joined classes and their own membership only. No action returns digests or credentials.

Database RPCs `write_quiz`, `read_quiz_draft`, `copy_quiz` and `close_quiz` enforce verified ownership independently of Server Actions. Direct table mutations are revoked. `write_quiz` accepts a class/quiz UUID, expected revision, draft fields and optional paired public/private snapshots. Revision zero creates a draft; existing drafts require their current revision. The database rejects mismatched key references, extra public fields, duplicate labels, invalid text and totals. `PT409` means reload a newer revision; `55000` means frozen/closed. Saving a draft leaves the published version unchanged; publication creates a new immutable version. See [data model](data-model.md) and [ADR 0003](adr/0003-quiz-publication.md).

Task 3 RPC: `start_quiz_attempt(target_class, target_activity, readiness)` accepts only UUIDs from a verified, enrolled Student. The readiness row must come from authenticated extension pairing and have fresh contact. Stage 3 adds the issuer and credential-binding wrapper in migration `202611190007`; its hosted pairing and reservation/finalization rollback checks passed by user confirmation. The transaction returns attempt/session/version IDs, attempt number, resumed flag, server start/deadline, and only the reserved public snapshot. It does not accept a client deadline or score. The server wrapper rejects malformed response fields. Hosted single-start/RLS, ten-way concurrent-start and start/publication race checks passed for the Stage 2 implementation; the concurrency probes have not been repeated after the Stage 3 wrapper.

Stage 3 HTTP pairing, contact, active ingestion and recovery endpoints are defined in the [monitoring protocol](monitoring-protocol.md). Website challenge issuance and recovery registration remain user-scoped; extension redemption, contact and ingestion use the existing server-only service-role client and require authenticated capabilities in addition to exact origin/version checks. No general-purpose privileged client is exposed to other features.

Task 2 defines strict shared local observation/context schemas. Task 3's [active ingestion contract](monitoring-protocol.md#active-ingestion-and-transport-gaps-task-3-partial) independently authorizes the bearer and record binding, validates bounded event batches, and acknowledges exact IDs only after the transaction succeeds.

After-end recovery adds `POST /api/monitoring/recovery` on the website origin. A verified student posts `{ grantId, secretHash, attemptIds }` generated by the extension. The reply gives the bound student, activity, attempt and session IDs, the grant ID (`connectionId`), the effective end and the expiry; it contains no usable secret. `403` means recovery was denied; `503` means temporary server failure. See the [recovery protocol](monitoring-protocol.md#after-end-recovery-task-3-partial) for the window, bearer and upload contract.

Task 4 RPCs: `save_answers(target_attempt, expected_revision, answers)` accepts no client clock and returns the new revision, the database save time and a late flag; `PT409` means reload, `55000` means the attempt ended, and answers after the deadline are stored only as recovered drafts. `submit_attempt(target_attempt, intent)` accepts `submit` or `student_stop`; timed attempts refuse the stop. `teacher_close_attempt(target_attempt, expected_revision)` rechecks ownership and the activity revision (`40001` means reload). `reconcile_deadlines(batch_size)` is owner/service-role only. The server wrappers in `apps/web/src/server/attempts` validate inputs and reject extra fields such as a client deadline.

Task 5 pages: `/teacher/classes/[id]/quizzes/[quizId]/grades` checks verified Teacher role and class/quiz ownership. Its `reviewGrade` Server Action rechecks the bound quiz and attempt before mutation. `prepare` computes objective grades from the reserved version's private keys and frozen final answers, keeping existing decisions. `confirm_held_points` and `adjust_grade` accept attempt UUID, question ID, integer earned hundredths and expected question revision; `PT409` means another review won and the teacher must reload. Adjustments preserve answers/possible points and append an owner-only audit record. `release_grade` rejects pending/incomplete grade sets even with `confirm_held=true`; `release_grades` skips those sets. `review_attempt` returns frozen public questions, final answers, grade revisions and separately labeled recovered drafts to the owner, but no keys. `read_grading_context` is owner-authorized and consumed by server-only grading code; it must never be forwarded to a student or Client Component. `/student/grades` calls `student_grades()` for one highest released finalized total per activity, with title/class name and no questions or keys. No student start/list feature is added.

Stage 3 Task 4 (2026-11-30, **implemented; entry enabled for testing**): `beginPlayerAttempt`, `refreshPlayerAttempt`, `savePlayerAnswers` and `endPlayerAttempt` proceed to verified Student authentication and invoke the existing reservation/save/finalization operations plus new `list_student_quizzes` / `read_student_attempt` projections. The server-only `studentPlayerEnabled` gate was enabled at the user's explicit direction for a testing deployment; re-closing it disables entry again. No elevated client, key, score or private snapshot enters the player. The applied development migration adds durable empty-save revisions, exact lost-ack retry handling and validated/deduplicated late drafts. `PT409` now means explicit copy review, not destructive reload. See the [authoritative player contract](exam-player.md) for shapes, transport budgets, local recovery and hosted verification boundaries.

Player actions keep authentication inside their reply error boundary: auth
lookup/role/session failures return the existing generic error without calling
attempt services or redirecting the mounted player to Login. No authentication
or database authorization check is skipped. This prevents automatic polling
during a backend outage from invoking Login's account/draft cleanup; manual
navigation/logout and global page guards remain unchanged.
