# Tori: agreed product decisions

Updated: 2026-11-18 (Asia/Singapore)

Status: Agreed requirements. The user approved the design in `docs/superpowers/specs/2026-11-18-tori-design.md`. Implementation has not started.

## Identity

- Name: Tori
- Subtitle: The Proctor Who Never Blinks
- Description: Behavior-aware online exam monitoring that deters cheating and protects integrity.
- Hero: Meet Tori. She never blinks. Your always-on proctor for honest online exams.
- Tone: Clear, friendly deterrence; avoid making exams feel intimidating.
- Visual identity and interface concepts are recorded separately in `docs/ui-design.md`.

## Version 1 scope

- Google Chrome on laptops; a Tori Chrome extension is required.
- Website for teachers and students, with accounts and teacher-created classes.
- Students sign up and join their teacher's class; their extension monitoring must be linked to the correct student, class, and exam attempt.
- Teachers can create built-in quizzes or attach a Google Forms exam link.
- Monitoring applies to both exam types.
- Initial capacity target: 30 students taking exams simultaneously across Tori. Higher capacity may be introduced in later versions; this is a target to validate, not a measured capacity claim.
- Second-device activity is outside the monitoring scope.

## Selected technical approach

- Next.js and TypeScript for the website and server endpoints.
- Tailwind CSS for styling.
- Supabase PostgreSQL and authentication.
- TypeScript Chrome extension using Manifest V3.
- Hard budget constraint: free-tier services only. No paid plans, paid add-ons, paid domains, time-limited credit/trial dependency, or automatic billing upgrades. Provider limits may constrain pilot availability; 30-student capacity still requires testing.
- Proposed website host: Vercel Hobby with its free provider subdomain, conditional on the deployment satisfying its non-commercial personal-use terms. Deployment context must be confirmed before selecting this host.
- Supabase Free is the proposed hosted database/authentication tier. Configure retention and usage monitoring within its quotas; do not assume paid backups or uninterrupted availability.
- For a no-cost controlled pilot, distribute the Chrome extension as an unpacked extension for manual installation in Developer Mode. Chrome Web Store publishing requires a developer registration fee; it is outside the zero-cost default unless a suitable already-registered account exists.
- Hosted email verification/reset delivery still needs a usable no-cost SMTP source. Supabase's built-in sender is limited to project-team recipients and is not sufficient for 30 student registrations. Keep verification required; do not silently remove it to avoid delivery setup.
- Google Forms API integration for authorized submission retrieval; the detailed authorization and student-matching flow still needs design.
- Alternative considered: React and Firebase. Next.js and Supabase were selected following the recommendation based on Tori's connected class, exam, grading, and reporting data.

## Classes and enrollment

- Teachers create classes; each class receives a generated enrollment code, similar to Google Classroom.
- Teachers can edit their classes and view enrolled student names, quizzes, scores, and session reports.
- Students have a Join a class option and enroll using the teacher's class code.
- Entering a valid class code enrolls the student immediately; teacher approval is not required.

## Accounts and sign-in

- Email and password is the default registration and login method for teachers and students, with email verification.
- Google sign-in is not required for Tori monitoring. Monitoring is associated with the authenticated Tori account and exam attempt through the connected extension.
- A Google Form may independently require a Google account according to its own settings.
- Google Forms submission checks require a reliable way to match the respondent to the Tori student; email collection or another identifier must be designed. Teacher authorization for the Forms API is separate from signing in to Tori.
- At registration, users select Student or Teacher. Teacher access does not require administrator approval.

## Built-in quizzes

- A quiz can contain one question type or mixed question types.
- Types: multiple choice, true or false, short text, long text, fill in the blanks, and matching.
- Teachers can customize the timer, theme color, number of items, and quiz sections.
- Teachers can configure the number of allowed quiz attempts, including retakes.
- The highest score across the student's quiz attempts counts as the final grade. Preserve earlier attempts for review (proposed implementation default).
- Each question has customizable points. Non-short/long-text questions default to 1 point per question.
- Multiple choice, true or false, fill in the blanks, and matching use a teacher-provided answer key for automatic grading.
- Short text can use automatic matching against teacher-provided accepted answers or manual grading.
- Long text requires manual grading.
- Teachers can make questions graded or ungraded and hold points pending review.
- Teachers decide whether and when grades are released.
- Text normalization, partial credit, matching-pair scoring, and grade release scheduling details remain to be designed.

## Session duration and completion

- Built-in Tori quizzes may have a teacher-configured timer. Each student receives the full configured duration from the start of their individual quiz attempt.
- At built-in quiz timer expiry, Tori automatically finalizes the student's saved answers. Timer expiry must be enforced on the server; unsynced/offline edits require an explicit recovery policy.
- Google Forms sessions are untimed and used for monitoring only. Teachers create a monitoring session linked to a Google Form for their class, and students join that session.
- Google Forms sessions have no exam countdown, deadline-triggered submission, or automatic submission attempt. This supersedes the earlier discussion of timed Google Forms sessions.
- Untimed sessions allow students to stop monitoring manually.
- Stopping monitoring before submitting the exam marks the session incomplete.
- Session reports become available to the professor after monitoring ends.
- Teachers can manually end abandoned or unclosed sessions so reports become available. Teacher closure is recorded as a critical event. Recommended report label: Unclosed session; description: Monitoring was interrupted and the student did not end the session. The teacher closed it for review.
- Teacher closure preserves the known submission status: a confirmed submission remains submitted; a known unsubmitted attempt is incomplete; unresolved Google Forms verification remains unconfirmed pending review. The critical event does not automatically establish cheating or change a grade.
- Google Forms submission verification still needs design. The agreed untimed flow lets the student stop monitoring manually after submitting.

## Leaving the exam: agreed policy

The following count as leaving the exam:

- Switching to another tab.
- Switching to another Chrome window.
- Minimizing the exam window or switching to another application.

On departure, record the departure time, warn the student that their behavior is monitored, and start the 5-second threshold.

After 5 continuous seconds away, mark the event as critical. On return, record the return time and absence duration. Critical events appear in the session report for professor review; they do not automatically establish cheating.

Chrome window focus information does not reveal the contents of another application. Warning visibility depends on the extension running and notification availability. Exact timing and recovery across browser background suspension must be verified in Chrome.

## Connection loss: agreed policy

1. Warn the student when possible that the connection was interrupted and reconnection is needed. A disabled extension cannot display its own warning.
2. Retry automatically and allow a 30-second reconnection window. For a timed built-in quiz, keep the exam timer running. Google Forms monitoring sessions remain untimed.
3. When the extension remains active during an internet outage, retain available events locally and upload them after reconnection.
4. After a prolonged interruption of more than 30 seconds, flag the session as Monitoring interrupted, allow the exam to continue, and show the monitoring gap in the professor's report.

Missing updates alone cannot distinguish internet loss, browser closure, extension disablement, or another interruption. The report must preserve that uncertainty. A monitoring interruption does not automatically fail the student or mark work incomplete; completion depends on submission status.

## Remaining discovery

- First deployment context.
- Whether any administrator role is needed beyond the agreed Student and Teacher roles.
- Exam availability, attempts, timer-expiry behavior, and submission verification.
- Google Forms authorization, identity matching, submission delays, and grade ownership.
- Data retention, report contents, monitoring recovery, deployment budget, and hosting.
