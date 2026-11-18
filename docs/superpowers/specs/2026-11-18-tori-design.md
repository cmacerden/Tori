# Tori version 1 design

Date: 2026-11-18 (Asia/Singapore)  
Status: Approved; wording condensed without changing scope.  
Sources: `docs/tori-decisions.md` and the discovery conversation. Defaults below originated as recommendations and are included in this approval.

## Intent

Tori — The Proctor Who Never Blinks — helps teachers run quizzes and review student behavior. Students know monitoring is active. Leaving the exam is logged; five continuous seconds away triggers a critical flag. Teachers interpret events. Flags do not automatically prove cheating or change grades.

Version 1 requires a Chrome extension, supports laptops using Google Chrome, and targets 30 simultaneous students. Test capacity before deployment; higher concurrency belongs to later versions. Monitoring covers built-in quizzes and Google Forms.

User-supplied brand copy:

- Description: Behavior-aware online exam monitoring that deters cheating and protects integrity.
- Hero headline: Meet Tori. She never blinks. Your always-on proctor for honest online exams.
- Hero subhead: Tori monitors online exam behavior, flags suspicious activity, and helps protect academic integrity — without making online exams feel like a surveillance movie.
- CTA: Let Tori proctor your next exam →
- Campaign: Who’s watching your online exams? Meet Tori. She never blinks.

## Visual identity and monitoring indicator

Visual identity and interface concepts are recorded separately in `docs/ui-design.md`. The UI design is still being explored.

## Goals and boundaries

- Classes use generated codes and immediate enrollment.
- Teachers create quizzes or Google Forms monitoring sessions.
- Accounts, attempts, scores, events, and reports stay linked.
- Teachers control points, review, grade release, attempts, and highest-score grading.
- Monitoring provides warnings, five-second critical flags, and 30-second reconnection.

Version 1 excludes webcam, microphone, screen recording, automated cheating verdicts, and other-application content inspection. It excludes mobile devices, other browsers, administrator and human-proctor roles, and institution billing.

Google Forms sessions are untimed monitoring only: no automatic submission, grading, or form editing. Professor reports appear after each student's monitoring ends; live alerts remain a future direction.

Tori cannot prevent second-device use or guarantee observation while the extension is disabled, Chrome exits, or the laptop sleeps.

Avoid false coverage claims, treating missing API responses as cheating, cross-class data exposure, exposed answer keys, lost saved answers at deadlines, and untested monitoring guarantees.

## Approaches considered and selected

1. **Selected: Next.js + TypeScript + Supabase + TypeScript extension.** PostgreSQL fits class, student, quiz, attempt, grade, and event relationships. Supabase supplies authentication/database services; Next.js supplies the website/endpoints. Less separate backend infrastructure still requires careful schemas, permissions, and deployment.
2. **Alternative: React + Firebase.** Viable, but Firestore would require different relationship/report modeling and selective duplication.

Foundation: Next.js App Router, TypeScript, Tailwind CSS, Supabase Auth/PostgreSQL, Chrome Manifest V3, and teacher-authorized Google Forms REST response retrieval. Check compatibility and pin versions during implementation.

### Free-tier-only budget

Use only free tiers: no paid plans, add-ons, domains, time-limited trials/credits, or automatic upgrades. This document creates no accounts/subscriptions. If quotas fall short, reduce usage or revisit scope without charges.

Proposed host: Vercel Hobby and its free subdomain, conditional on personal, non-commercial eligibility. The deployment context remains unanswered.

Use Supabase Free: currently 500 MB database, 5 GB egress, pausing after one inactive week, and no automatic backups. Test actual pilot usage; 30 concurrent students does not establish monthly quota suitability. Check availability before exams; do not generate artificial traffic to avoid pausing.

Pilot extension installation/updates are manual through Chrome Developer Mode. Confirm laptops permit unpacked extensions, track supported versions, and check readiness before exams. Chrome Web Store registration costs money and is outside the default zero-cost distribution.

Email verification/reset remain required. Supabase's default SMTP reaches only project-team addresses at two messages/hour, insufficient for 30 registrations. Select and test free custom SMTP or an eligible existing mailbox/domain before hosted enrollment. Resend Free requires an existing verifiable sender domain; domain purchase is not included. Test local email through Mailpit. Do not disable verification to avoid setup.

Use Supabase Cron/pg_cron for deadline reconciliation and retention after checking availability/resources. Vercel Hobby's once-daily cron cannot serve quiz deadlines. Reject late edits at the deadline even if finalization runs later.

Store meaningful events, upsert latest connectivity, and bound job history/queues instead of retaining every heartbeat. Monitor usage and keep local exports as needed because automatic backups are absent.

Limits were checked on 2026-11-18; recheck before deployment. Availability, email delivery, domain eligibility, and capacity remain deployment prerequisites, not production service guarantees.

## Accounts and permissions

Register with name, email, password, and Student/Teacher selection. Email/password is the default; email verification is required. Teacher selection needs no administrator approval. Monitoring does not require Google sign-in.

Defaults:

- One role per account; password reset supported.
- Teachers manage only their own classes, quizzes, sessions, and enrolled-student reports. Self-selection grants no other teacher's data.
- Students access joined classes, published exams, their attempts, and released grades; never answer keys or other students' records.
- Enrollment codes are cryptographically random, rotatable, and immediately enroll students when valid/active. Teachers can remove students.
- Public user metadata cannot authorize privileged operations. Server-controlled setup validates and restricts role changes.
- Google form authorization is separate from Tori login. Keep provider tokens server-side, away from students and extensions.

## Classes and exams

Teachers edit classes, view student names, and manage quizzes, scores, and reports. Students use Join a class and its code.

A class contains exam activities referencing a built-in quiz or Google Form. Each student attempt has a separate identity and monitoring session, distinct from its activity and extension connection.

Teachers save drafts, publish activities, and close them to new attempts. Scheduled publication is deferred. Existing attempts continue after closure. After the first attempt starts, grading questions/point totals lock; copy the quiz for a new version. Check availability and attempt limits server-side.

## Built-in quiz builder

Mix types or use one type per quiz:

- Multiple choice and true/false.
- Short and long text.
- Fill in the blanks.
- Matching.

Teachers customize timer, theme color, item count, sections, question points, graded/ungraded status, held points, grade release, and allowed attempts/retakes. Non-text questions default to one point per question. The highest score counts.

Defaults:

- Sections have headings but no separate timers. Item count reflects created questions; show the teacher's target during authoring.
- Multiple choice has one correct option; true/false has one correct value.
- Fill-in supports multiple blanks and accepted answers per blank. Matching uses two lists and correct pairs.
- Objective grading is all-or-nothing; partial credit is deferred. Matching defaults to one point for the whole question.
- Short text supports manual grading or whole-response matching against accepted variations. Ignore case, trim outer whitespace, and collapse repeated whitespace; punctuation/accents matter. Apply the same rule to blanks.
- Long text is manually graded. Teachers must set text-question points before publication.
- Held points stay pending until confirmed. Ungraded questions are excluded from possible points. Never silently treat pending points as zero.
- Unanswered objective questions earn zero; unanswered manual questions remain reviewable. Timed submission accepts blanks.
- Teachers manually release quiz grades. Before release, students see submission status without scores/answer keys. Finalized retakes follow release controls. Scheduled release is deferred.
- Use the highest finalized score and preserve all attempts. No finalized attempts means pending. Point totals stay fixed across attempts. Teachers may review an older finalized grade while a retake awaits checking.

## Built-in attempt lifecycle

States: not started, in progress, submitted, timed out, manually stopped incomplete, teacher ended incomplete. Keep completion, grading, and monitoring separate.

Start requires verified login, enrollment, an open/published activity, an available attempt, and a connected extension. Reserve attempts atomically to enforce limits under concurrent requests. Allow one active attempt per student/activity; refresh or recoverable reconnect resumes it without consuming another.

The server sets `started_at` and optional `deadline_at`. Each student gets the full duration from their own start. The browser displays the countdown; the server enforces it. Retakes receive new IDs/durations.

Autosave answers with saved/unsaved feedback. Submission ends the attempt and monitoring. At expiry, finalize server-saved answers, including blanks, and record automatic submission. Finalization is idempotent; a periodic server job handles absent clients. Reject post-deadline edits.

Keep unsynced answers locally and show their unsaved status. Late uploads cannot alter expired submissions; retain recovered drafts for teacher adjustment. Client timestamps cannot bypass deadlines.

Untimed attempts can be stopped manually; stopping before submission is incomplete. Interruptions alone do not end attempts. Deliberate incomplete stops consume attempts; teachers may raise limits. Timers continue during outages.

Teachers can end abandoned/unclosed sessions and release reports. Record a critical event labeled **Unclosed session**: “Monitoring was interrupted and the student did not end the session. The teacher closed it for review.” Overtime is unsuitable for untimed sessions.

Show active sessions with last-contact/connection status; detailed reports remain post-session. Do not automatically close after a 30-second interruption. Untimed attempts remain resumable until a student or teacher ends them.

Teacher closure atomically ends monitoring and releases the active-attempt reservation. It consumes an attempt; another needs remaining allowance. Concurrent submission/closure is idempotent: submitted stays submitted. Preserve answers/events. Unsubmitted built-in attempts become teacher ended incomplete, without automatic grading. Google Forms retains confirmed/pending submission verification separately. Record the teacher/time without claiming an exact student departure time. Critical closure does not automatically change grades or establish misconduct.

## Google Forms monitoring lifecycle

Teachers create class sessions linked to Forms; students join for untimed monitoring and manually stop after submission. Stopping before submission is incomplete. No exam timer or automatic submission applies.

Setup contract:

- Teacher provides a respondent link and authorizes a Google account that can read responses. A link alone cannot verify submission. Check authorization, form identity, and student matching before publication.
- Require verified respondent-email collection matching the student's verified Tori email. The form may require a Google account even though Tori uses email/password.
- If this identity rule is unsuitable, agree/test another mapping before enabling verification; never substitute names or unverified self-reports.
- Google Forms retains grading, keys, release, and score display. Tori shows monitoring/submission status without importing unreleased grades. Tori's highest-score rule applies to built-in quizzes.
- Tori limits monitored attempts. Teachers configure Form response settings for retakes; Tori cannot enforce all attempts/access through the external link.

At start, record form ID, student, and existing response IDs/timestamps; bind the attempt to its exam tab. Observe only that target context. Refresh resumes tracking; navigating elsewhere counts as leaving. Test binding/recovery across respondent redirects and sections.

On monitoring stop, check for a new matching response during the attempt. Exclude older responses and prevent reuse across attempts. Changed `lastSubmittedTime` on an existing response means an edit, not automatically a retake.

Distinguish confirmed from unconfirmed submission while retrying. API failures never prove non-submission. Retry for two minutes, then require teacher review. Confirmed stopping-before-submission means incomplete. Preserve stop/submission timestamps when responses appear later.

## Monitoring rules and limits

Monitor only explicit attempts until they end; do not collect general browsing history.

Leaving means another tab/window becomes active, minimizing the exam window, or focusing another application. These signals do not reveal other-app content. Another window merely visible in split-screen does not prove use.

Persist departure time and warn when possible. Five continuous seconds away produces one critical event. Record return/duration. Returning sooner cancels escalation but keeps a brief departure log. Merge overlapping tab/window signals and transient window-focus events to avoid double counting.

Use elapsed timestamps, not tick counts. Persist attempt, target tab/window, departure, event IDs, and unsent events; reconcile elapsed absence after restart/reconnect. Manifest V3 workers can stop, and Chrome alarms cannot provide a precise five-second timer. Use immediate timing while active plus durable recovery. Interrupted execution must show a gap, not invented coverage.

Use extension notifications and an exam-page indicator where possible. Permissions/OS settings may suppress alerts. Show readiness guidance and record warning attempts without claiming they were seen. Do not inject warnings into unrelated sites.

## Connection loss and recovery

Retry automatically for 30 seconds, preserve locally observed events, and let the exam/timed countdown continue. After 30 seconds, flag **Monitoring interrupted** for professor review, separately from five-second absence flags.

Use authenticated periodic extension updates. The builder chooses/tests heartbeat interval/transport against worker suspension and throttling. Missing updates mean unconfirmed connectivity, not a known cause. Record last confirmed observation and recovery, not an exact disablement time.

During network-only failure, queue events locally and retry upload. A stopped extension observes nothing. Reconcile recovered logs with server gaps, retaining transport history and distinguishing local coverage from unknown coverage. Deduplicate using attempt-scoped IDs/sequences. Late uploads cannot reopen attempts or change deadlines.

Client events are not tamper-proof. Retain device event/server receipt times and clock-anomaly metadata. Do not claim detection of every manipulation, browser profile, or second device.

## Architecture and data

Website: public introduction, accounts, teacher/student classes, quiz authoring/taking, grading, and completed-session reports. Layout/visuals are builder choices, with separate visual review if requested.

Endpoints: account setup, enrollment, publication, atomic attempt start, autosave, finalization, grading/release, extension connection, event ingestion, session stop, and Forms verification. Keep sensitive operations server-side. Validate identity, role, enrollment, ownership, transitions, and limits. Extensions receive only their student's allowed attempt context.

Proposed entities:

- `profiles`, `classes`, `class_memberships`, `class_invite_codes`.
- `quizzes`, `quiz_sections`, `questions`, private `answer_keys`.
- `exam_activities`: type, publication status, attempt limit, optional built-in duration.
- `attempts`, `answers`, `question_grades`, release metadata.
- `monitoring_sessions`, `monitoring_events`, `connection_gaps`, `form_submission_checks`, private `google_connections`.

Keep immutable published question/point context and all attempts. Separate completion, grading, release, connectivity, and severity fields. Enforce ownership through row-level policies. Students cannot query keys/provider credentials. Never bundle elevated server credentials in clients/extensions. Extension pairing must validate Tori's origin and reject arbitrary pages starting sessions.

## Session reports

Teachers see student names, quizzes, scores, and individual reports after monitoring ends.

Include student/activity, attempt number, start/end/duration, stop reason, submission state (confirmed/incomplete/unconfirmed), departures/durations, critical events, interruptions, recovered offline coverage, and verification notes. Built-in grades show pending/released states. Preserve attempts; use the highest finalized score. Students see only their status/released grades; detailed monitoring reports are teacher-only.

Retention originated as a recommendation: keep attempts/grades until class deletion; delete detailed events after 90 days while retaining summaries and expiry notes. Document teacher deletion and retention behavior.

## Verification before pilot use

- **Chrome:** both exam types; tabs/windows, minimizing, other applications, returns under/over five seconds, repeated signals, refresh/navigation, exit, worker suspension, sleep, disabled notifications/extensions, network loss, and recovery.
- **Quizzes:** grading/points, manual holds, release visibility, highest finalized attempt, deadlines, autosave, blanks, duplicate submissions, offline drafts, and concurrent starts.
- **Authorization:** self-selected roles cannot access other teachers' data; students cannot access keys, unreleased grades, others' reports, or provider tokens.
- **Forms:** authorization, verified identity, sections, successful/blocked submissions, historical responses, API delays, token expiry, and retakes.
- **Load:** 30 students with representative saves/events. Measure report availability, duplicates/loss, deadlines, and gap classification before claiming capacity.

## Builder choices

Choose compatible pinned versions, repository structure, focused components, endpoint names, indexes, retry backoff, pagination, heartbeat implementation, extension packaging, and exact server-job mechanism. Keep migrations/access policies in source control. Preserve this design and verify target-browser behavior.

## Technical sources

- [Next.js features](https://nextjs.org/docs/app/getting-started)
- [Supabase email/password](https://supabase.com/docs/guides/auth/passwords)
- [PostgreSQL/access controls](https://supabase.com/docs/guides/database/overview)
- [Chrome tab events](https://developer.chrome.com/docs/extensions/reference/api/tabs)
- [Chrome window focus/state](https://developer.chrome.com/docs/extensions/reference/api/windows)
- [Chrome worker lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle)
- [Chrome storage](https://developer.chrome.com/docs/extensions/reference/api/storage)
- [Google Forms responses](https://developers.google.com/workspace/forms/api/reference/rest/v1/forms.responses)
- [Supabase Free limits](https://supabase.com/pricing)
- [Supabase SMTP restrictions](https://supabase.com/docs/guides/auth/auth-smtp)
- [Supabase Cron](https://supabase.com/docs/guides/cron)
- [Vercel Hobby eligibility](https://vercel.com/docs/plans/hobby)
- [Vercel Cron limits](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing)
- [Unpacked extensions](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world)
- [Web Store registration](https://developer.chrome.com/docs/webstore/register/)
- [Resend domains](https://resend.com/docs/dashboard/domains/introduction)

## Approval

Builder review identified abandoned untimed sessions; teacher closure and critical events now address it. The user approved the design, including recommended defaults. Implementation planning is next; scaffolding, installations, and product code have not started.

