# Foundation server contracts

P02 authoring: the owning verified teacher posts fields to `updateQuiz` at `/teacher/classes/[id]/quizzes/new` or `/teacher/classes/[id]/quizzes/[quizId]`. Each request rechecks verified identity, stored Teacher role and class ownership. `preview` validates all questions/keys and returns only the public snapshot; answer controls are interactive but do not save or grade preview answers. `save` stores incomplete draft fields privately. `publish` validates and atomically saves the draft plus public/private snapshots. A successful save returns only ID, revision, a saved-page link and a message; publication may also return a public preview. Failure preserves the editor's entries and shows feedback.

Status: Foundation, quiz-publication and answer save/finalization behavior implemented. The Task 3 reservation RPC passed hosted single-start/RLS, ten-way concurrent-start and start/publication race checks. The Task 4 RPCs passed a hosted rollback-only fixture covering stale saves, malformed answers, duplicates, late recovery, timeout reconciliation and teacher closure, plus a hosted five-way concurrent save and save/submit race probe; pg_cron schedules the deadline job every minute. No student-facing start action, grade or monitoring API is exposed.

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

Class names are trimmed, 1–120 characters. Passwords are 12–128 characters. Email, roles and UUIDs are validated. Role setup metadata is a convenience default only and never authorizes access.

`GET /auth/callback` exchanges a PKCE code and redirects to a validated local path. No external, backslash, control-character or encoded redirect is accepted.

Teacher class projections contain ID/name/creation time. Rosters return only student ID/display name to the owning teacher. Students see joined classes and their own membership only. No action returns digests or credentials.

Database RPCs `write_quiz`, `read_quiz_draft`, `copy_quiz` and `close_quiz` enforce verified ownership independently of Server Actions. Direct table mutations are revoked. `write_quiz` accepts a class/quiz UUID, expected revision, draft fields and optional paired public/private snapshots. Revision zero creates a draft; existing drafts require their current revision. The database rejects mismatched key references, extra public fields, duplicate labels, invalid text and totals. `PT409` means reload a newer revision; `55000` means frozen/closed. Saving a draft leaves the published version unchanged; publication creates a new immutable version. See [data model](data-model.md) and [ADR 0003](adr/0003-quiz-publication.md).

Task 3 RPC: `start_quiz_attempt(target_class, target_activity, readiness)` accepts only UUIDs from a verified, enrolled Student. The readiness row must be issued by future authenticated extension pairing and have fresh contact; no production issuer exists. The transaction returns attempt/session/version IDs, attempt number, resumed flag, server start/deadline, and only the reserved public snapshot. It does not accept a client deadline or score. The server wrapper rejects malformed response fields. Hosted single-start/RLS, ten-way concurrent-start and start/publication race checks passed.

Task 4 RPCs: `save_answers(target_attempt, expected_revision, answers)` accepts no client clock and returns the new revision, the database save time and a late flag; `PT409` means reload, `55000` means the attempt ended, and answers after the deadline are stored only as recovered drafts. `submit_attempt(target_attempt, intent)` accepts `submit` or `student_stop`; timed attempts refuse the stop. `teacher_close_attempt(target_attempt, expected_revision)` rechecks ownership and the activity revision (`40001` means reload). `reconcile_deadlines(batch_size)` is owner/service-role only. The server wrappers in `apps/web/src/server/attempts` validate inputs and reject extra fields such as a client deadline.
