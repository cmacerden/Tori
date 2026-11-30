# Gated built-in exam player

Updated: 2026-11-30. **Status: Stage 3 Task 4 implemented; Student entry enabled 2026-11-30 by explicit user direction for a testing deployment. Hosted SQL checks and the controlled authenticated browser journey passed; remaining monitoring gates/readback remain unverified.** See [implementation progress](implementation-progress.md) for evidence. The [approved design](superpowers/specs/2026-11-18-tori-design.md) governs behavior.

## Entry and authorization

`apps/web/src/server/attempts/player-gate.ts` exports `studentPlayerEnabled = true` (enabled 2026-11-30 for the user-approved testing deployment). Class pages list published exams, the activity/attempt routes render, and every player Server Action proceeds to authentication. There is no environment-variable, URL or client-side override. Re-closing the gate is a one-line code change. This does not change the existing development extension-setup controls or previously available database reservation RPC.

The implemented, gated routes are:

- `/student/classes/[id]/activities/[activityId]`: details/readiness and the player in the **same tab and document**.
- `/student/attempts/[id]`: authorized lookup and redirect to the canonical activity route. Ended attempts use an `attemptId` query to show the saved-answer receipt.

The gate was flipped early, before the remaining monitoring checks, at the user's explicit direction for a testing deployment. That exception does not mark Task 4 or monitoring Tasks 1–3 complete and does not establish start/negative or overflow/renewal evidence. Do not apply migrations automatically.

All player actions use the verified Student's existing cookie-scoped Supabase client. They never use an elevated key. The database separately checks ownership and current enrollment. The [safe shared schemas](../packages/contracts/src/player.ts) include no keys or grades; direct quiz-version table access remains teacher-only.

Authentication runs inside each action's existing error boundary. A failed auth
lookup or role/session rejection returns a generic action error without accessing
attempt data or navigating away from the mounted player. This preserves the local
draft during a temporary backend/auth outage; it does not grant access, renew a
session or make manual offline navigation safe. Explicit logout/account cleanup
is unchanged.

## Readiness, start and resume

The details screen explains monitoring, the timer, attempt consumption and local drafts. Start/resume obtains a real website pairing challenge, redeems it through the existing extension bridge, checks fresh readiness, then invokes the existing atomic reservation wrapper. The extension independently checks the canonical player URL's class/activity against the challenge. Recovery registration still uses `/student/extension` only.

The reserved attempt is rendered without navigation, preserving its Chrome tab/window binding. Active contact is requested immediately after reservation so the observer learns the active context. If this confirmation fails after reservation, the player preserves the reserved attempt and warns; it does not pretend monitoring is confirmed or create another attempt. Refresh requires readiness and resumes the original attempt/deadline. An ended receipt can be opened without starting another attempt.

## Student projections and saves

Migration [`202611290001_quiz_player.sql`](../supabase/migrations/202611290001_quiz_player.sql) is applied on the development project (user-confirmed, 2026-11-30); do not reapply it. It adds:

- `list_student_quizzes(target_class)`: enrolled verified Students only; published quiz settings, their own attempt count and active/latest IDs. No questions, keys or scores. Closed activities appear only if that Student has an attempt; drafts never appear.
- `read_student_attempt(target_attempt)`: only the enrolled verified attempt owner; original public snapshot, saved answers, answer revision, completion state, deadline, monitoring last contact and server time. Reads use class-then-attempt locking and reconcile an elapsed active deadline through the existing finalization transaction. This can end an expired attempt; it never renews contact or changes its deadline.
- `attempts.answer_revision`: backfilled from the previous maximum answer-row revision. Full-answer saves increment it even for `{}`, so clearing answers cannot reset revision tracking.

`save_answers` checks Student identity, ownership, enrollment and the frozen public questions under class-then-attempt locks. It supports all six types, including multiple matching rows with distinct left/right IDs. The full answer map is limited to 500 questions, each text field to 100,000 characters, and compact web transport to 512 KiB; PostgreSQL independently caps the whitespace-inclusive JSONB representation at 1 MiB. An oversized edit is rejected visibly without changing the previous local draft.

An exact retry of the immediately preceding revision and answer map returns the current revision without writing again. A stale *different* answer map returns `PT409`. Late saves are still validated, deduplicated by attempt/revision/answer content under the attempt lock, and stored in `private.recovered_drafts`; they never replace server-saved or frozen submitted answers. Late acknowledgements can legitimately contain revision zero.

## Drafts, conflicts and ending

The client serializes saves, refreshes and submission. An 800 ms debounce saves the full answer map; a response acknowledges only the sent copy and cannot erase newer edits. Submission waits for a successful save of the latest answers. Failed or conflicting saves block submission and retain the draft. A second confirmed submit is safe through the existing idempotent server transition.

Local answer backups live under `tori:attempt-draft:<student UUID>:<attempt UUID>` in website `localStorage`, never extension storage, and contain revision, answers and update time only. They are same-origin device data, not tamper-proof evidence or a submission. The next read removes drafts older than 24 hours. Storage failures are visible; the page warns that closing it can lose unsaved answers. Login/teacher views, logout and account identification clear old-account drafts through the existing account-cleanup component. A late response after the player unmounts/logs out cannot rewrite its backup.

Reload restores a local unsaved draft for review. If its base revision differs from the server's, autosave pauses. The UI shows both copies and requires an explicit choice; it never silently replaces newer server work. Ended attempts retain an unsaved local copy separately. A timed late draft can be sent for teacher review, with explicit confirmation that submitted answers did not change. Untimed stop explains incomplete status and attempt consumption; timed attempts do not offer it.

The countdown is anchored to database time and elapsed client time. Reaching local zero pauses editing and checks the server; it does **not** submit based on a client clock. The existing server deadline/job remains authoritative. Disconnection does not make an attempt incomplete. An ended result shows no score; existing teacher preparation/review/release and Student released-grade pages remain unchanged.

## Monitoring indicator and verification boundaries

The owl stays awake while the server session is active and sleeps after ending. Last contact older than 30 seconds shows a separate interruption warning without alleging a cause or misconduct. The website's status read does not count as extension contact. Ending asks the extension to check the now-ended capability; server denial stops observation while preserving unsent journal records. The ended screen links to the existing authenticated monitoring-recovery setup control.

Checks:

```powershell
npm.cmd test
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run db:syntax
npm.cmd run build:extension
npm.cmd run test:e2e -- tests/e2e/quiz-player.spec.ts
```

[`tests/db/quiz-player.sql`](../tests/db/quiz-player.sql) is a **rollback-only** fixture, to run whole after the new migration on an explicitly selected development project. It checks verified roles, enrollment/peer isolation, six answer types, empty saves, retries/conflicts, closed activities, deadline reconciliation, validated late recovery and preserved final answers.

Chrome tests use the actual extension and player components in a temporary profile, but **synthetic response-only services**, not Next authentication or hosted Supabase. They cover same-tab readiness, six controls, autosave, refresh/resume, submit, offline failure, server expiry and separate answer recovery. Traces are disabled. They do not complete the teacher-create → student-take → teacher-review/release → student-grade hosted journey, notification-denial or load gates. Task 4 stays unchecked until its required checks pass.

Separately, the user approved temporary localhost-only gate activation and
performed private synthetic sign-ins while the agent drove the real hosted-backed
UI. The six-type teacher/student/release journey, resume, blank retake/highest
score and untimed stop passed. A physical offline test exposed a player auth-error
redirect; the narrow action error-boundary fix and a fresh offline-expiry/
separate-draft retry passed. The gate was restored to false afterward.
The user-run [`hosted-player-readback.sql`](../tests/db/hosted-player-readback.sql)
checkpoint passed: timed submission preserved, exactly one separate False draft,
zero active test attempts. Five stored monitoring observations with zero after-end
receipts do not verify monitoring after-end delivery/drain for this retry.
User-approved [`hosted-player-cleanup.sql`](../tests/db/hosted-player-cleanup.sql)
is a guarded committing cleanup for this exact fixture only; the user confirmed
it passed and Chrome Forget pairing was done, preserving auth accounts/profiles.
Do not rerun it against the removed fixture. Remaining monitoring gates are not
complete, and the player remains disabled.
