# ADR 0003: Private drafts and atomic quiz publication

Date: 2026-11-24 (Asia/Singapore). Status: Implemented; hosted transaction and Chrome checks passed.

Keep incomplete form fields in `private.quiz_drafts`. Only the owning verified teacher can read them through `read_quiz_draft`. The authoring screen necessarily returns that teacher's own editable answers; students and extensions have no draft/key access.

Publish a new immutable `public.quiz_versions` snapshot and its `private.quiz_version_keys` row in one `write_quiz` transaction. Switch the activity's version pointer in the same transaction. Saving a draft leaves the published snapshot unchanged. Historical snapshots have no client mutation privileges. All six public question shapes and private key references are validated again inside PostgreSQL because callers can invoke RPC directly.

Quiz mutations lock the class, then the activity. The future start transaction must take the same locks and set `first_started_at` while reserving its published version. This marker rejects further draft saves and publications. Copy creates a separate draft without a version or freeze marker. Activity closure only changes activity availability; it must not finalize existing attempts. No start/reservation implementation exists in this slice.

Use expected revisions for saves/publication/closure. A conflict returns custom SQLSTATE `PT409` (HTTP 409). Deliberately raising `40001` caused the hosted PostgREST 14.18 race probe to retry until upstream timeout; five concurrent publications passed after this correction. See [Supabase's documented retry issue](https://supabase.com/kb/troubleshooting/high-cpu-and-infinite-transaction-retries-when-using-custom-error-codes-in-rpc-functions-77326b).

Keep matching IDs independent and show the right list alphabetically, so ID/position conventions do not encode pairs. Reject duplicate visible labels within choice options or either matching list. PostgreSQL uses JavaScript-compatible whitespace and UTF-16 text-length checks so direct RPC cannot publish a key that the TypeScript grader later rejects.

Costs: publication validation exists in both TypeScript and SQL and needs parity regressions. The application continues to use user-scoped database clients, without a service-role key. Revisions reject stale saves rather than merging concurrent edits.
