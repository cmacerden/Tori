# Built-in grading rules

Implemented: public question/answer/attempt/grade schemas, server grading, teacher review and student released-grade pages. The user confirmed grading migrations through `202611240006_grade_review_safety.sql` and rollback checks succeeded; authenticated Chrome grading checks passed 3/3.

- Store points as integer hundredths: 100 means one point. Objective questions default to 100; short/long text require explicit points.
- Choice and true/false require an exact answer. Blanks and matching use all-or-nothing grading for the whole question.
- Automatic short text and blanks ignore case, trim outer whitespace and collapse repeated whitespace. Accents and punctuation remain significant.
- Manual short text needs no automatic answer key. Manual text and held questions stay pending, including unanswered work.
- Ungraded questions are excluded from possible points. Unanswered objective questions receive zero.
- A pending question makes the total pending; pending points are never silently treated as zero. All-ungraded quizzes have no numeric percentage.
- Validate private keys against public question types/IDs before grading. Blank answers follow public blank order. Unknown answer IDs, duplicate question/option IDs, malformed keys, impossible scores and unsafe totals are rejected.
- Public schemas reject extra fields, including answer keys. Server modules import `server-only`; tests replace only that environment marker so real grading logic executes.
- Student grade shapes distinguish hidden, pending and released results. Database ownership/release checks authorize the projection; schemas alone do not.
- Preparing submitted grades is an explicit teacher action using frozen final answers and keys; revisiting a page does not write grades. Existing manual decisions are preserved.
- Every published question must have a grade with its frozen possible points before release. Pending points cannot be bypassed by a confirmation flag or bulk release; bulk release skips pending/unprepared attempts.
- Manual decisions require the current question-grade revision and retain previous/new points, actor and timestamp in teacher-only audit history. Stale tabs fail rather than overwrite.
- Editing any released grade hides that attempt until re-release. Student totals contain one highest released finalized score per activity; a pending, unreleased or lower retake cannot replace it. Raw question-grade rows and review history are teacher-only.

Source: [approved design](superpowers/specs/2026-11-18-tori-design.md). Implementation: `packages/contracts/src/questions.ts`, `packages/contracts/src/exams.ts`, and `apps/web/src/server/grading/grade.ts`.
