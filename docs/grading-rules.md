# Built-in grading rules

Implemented: shared public question/answer/attempt/grade schemas and private server grading. Quiz publication, persisted attempts and revisioned answer saves are implemented; manual review UI and grade release are later work.

- Store points as integer hundredths: 100 means one point. Objective questions default to 100; short/long text require explicit points.
- Choice and true/false require an exact answer. Blanks and matching use all-or-nothing grading for the whole question.
- Automatic short text and blanks ignore case, trim outer whitespace and collapse repeated whitespace. Accents and punctuation remain significant.
- Manual short text needs no automatic answer key. Manual text and held questions stay pending, including unanswered work.
- Ungraded questions are excluded from possible points. Unanswered objective questions receive zero.
- A pending question makes the total pending; pending points are never silently treated as zero. All-ungraded quizzes have no numeric percentage.
- Validate private keys against public question types/IDs before grading. Blank answers follow public blank order. Unknown answer IDs, duplicate question/option IDs, malformed keys, impossible scores and unsafe totals are rejected.
- Public schemas reject extra fields, including answer keys. Server modules import `server-only`; tests replace only that environment marker so real grading logic executes.
- Student grade shapes distinguish hidden, pending and released results. Schemas do not authorize release: server ownership/release checks must choose the safe projection when those services are implemented.

Source: [approved design](superpowers/specs/2026-11-18-tori-design.md). Implementation: `packages/contracts/src/questions.ts`, `packages/contracts/src/exams.ts`, and `apps/web/src/server/grading/grade.ts`.
