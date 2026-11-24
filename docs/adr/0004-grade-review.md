# ADR 0004: Explicit grade preparation and revisioned review

Date: 2026-11-24. Status: Implemented; user-confirmed hosted rollback checks and agent-run authenticated Chrome verification passed.

## Decision

Teacher review reads frozen published questions and final answers. Preparing missing objective grades is an explicit Server Action, not a side effect of rendering a page. Existing manual decisions are preserved by insert-on-conflict.

The database validates a complete set of published IDs and frozen possible points. Manual changes require the current question-grade revision, lock class then attempt, preserve answers/possible points, append an audit row and invalidate the attempt's release. Stale reviews fail with `PT409`.

Raw question grades and audit history are teacher-only under RLS. Students use an authenticated security-definer projection containing only their highest released finalized totals. Release requires complete, non-pending grade rows; bulk release skips unprepared/pending attempts.

## Consequences

Review navigation and prefetch cannot write grades. Two open review tabs cannot silently overwrite the same question. Preparing missing rows does not recalculate prior decisions. A changed grade disappears from the student projection until re-release; an older released score may remain visible meanwhile. No extension-readiness bypass or student exam start is introduced.

This is the implementation of the existing [approved grading rules](../superpowers/specs/2026-11-18-tori-design.md#built-in-quiz-builder), not a product-scope change. Verification evidence lives in [implementation progress](../implementation-progress.md).
