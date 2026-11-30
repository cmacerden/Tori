# Development setup

Updated: 2026-11-20. Use hosted Supabase through its web dashboard. Docker is not required.

## Connect Tori

1. Create or select a **Free** development project at [Supabase](https://supabase.com/dashboard). Keep automatic billing upgrades off.
2. Copy `apps/web/.env.example` to `apps/web/.env.local`. Set the project URL and publishable key from the dashboard. Existing account/class/quiz/grading features need no service-role key; the new Stage 3 extension redemption/contact endpoints additionally require the server-only configuration below. Keep keys out of Git.
3. Review existing schema/migration history. On a new project, apply the versioned SQL files in filename order through SQL Editor. Existing projects need only unapplied migrations: quiz publication uses `202611190003_quizzes.sql`, `20261123195825_quiz_validation.sql` and `20261123200136_quiz_conflicts.sql`; attempt reservation uses `202611190004_attempts_and_pairing.sql`; grading release uses `202611190006_grading_release.sql`; foundation/security migrations remain required. The quiz and attempt migrations were applied to the Tori development project on 2026-11-24. Do not rerun an applied migration or reset the hosted database.
4. Configure hosted Auth: email/password, email confirmation, 12-character minimum passwords and current-password requirements for password-authenticated changes. Verify recovery sessions can still change passwords.
5. Set Auth Site URL to `http://127.0.0.1:3000`. Allow `http://127.0.0.1:3000/auth/callback` and `http://127.0.0.1:3000/auth/callback?next=/reset-password`. Keep `TORI_ORIGIN` consistent; adjust these together if the app uses another address.
6. With Node 24 and npm 12, run `npm ci`, then `npm run dev`. Register and test verification, login/logout and password recovery.

Hosted Auth settings are separate from `supabase/config.toml`. Editing local CLI configuration does not configure the hosted project. Versioned migrations remain the authoritative schema history when applied through the dashboard; record successful applications without credentials or real student data.

Hosted email must be checked separately. Supabase's default sender has restrictions; do not assume arbitrary student addresses can receive messages. Configure a suitable free sender before enrollment. Keep verification enabled. See the [approved budget/email rules](superpowers/specs/2026-11-18-tori-design.md#free-tier-only-budget).

## Checks

| Command | Purpose |
| --- | --- |
| `npm test` | Identity, input, redirects, logout and legacy reset safeguards. |
| `npm run typecheck` | Web/extension/contracts TypeScript. |
| `npm run lint` | Source lint. |
| `npm run build` | Production build. |
| `npm run db:syntax` | Statement parsing; does not execute SQL functions or RLS. |
| `npm run test:e2e` | Public/account UI and anonymous guards. Authenticated quiz tests are opt-in with synthetic fixtures. |
| `npm run build:extension` | Bundle the development extension into ignored `apps/extension/dist`. |

After connection, use synthetic teacher/student accounts to test ownership, enrollment, code rotation/removal, role races and forbidden access. Check email recovery, keyboard use, long names and 200% zoom.

Existing `test:db`, `test:db:sql`, `.env.test.example` and local start/stop/reset scripts belong to the previous local setup. They are not the hosted workflow. The HTTP fixture runner intentionally rejects hosted targets: keep that protection and never give it hosted credentials. Adapt remote tests for an explicitly selected development project with bounded fixture cleanup before running them.

Hosted connection, migrations, database isolation, concurrency and authenticated dashboard flows have been verified. Recovery email arrives, but its link currently opens Login; the reset form and replacement-password login remain unverified. See [implementation progress](implementation-progress.md) before completing Stage 1.

## Welcome and toolchain

The homepage reuses `welcome-site/dist`. Web dev/build scripts generate `apps/web/public/welcome`; edit source/adapter rather than generated files. Log in opens `/login`.

Use pinned manifests and lockfile. Verified runtime: Node 24.21.0, npm 12.2.0. Chrome is needed for browser checks. If Windows reports locked native modules during `npm ci`, stop this checkout's dev/test server first.

PostgreSQL generates invite codes and keeps their HMAC key private. Preserve that key in backups; replacing it invalidates outstanding codes.

Decisions: [foundation](adr/0001-foundation.md), [hosted Supabase](adr/0002-hosted-supabase.md).

## Quiz publication checks

Run the complete [quiz publication SQL check](../tests/db/quiz-publication.sql) in the development project's SQL Editor. It creates only bounded synthetic fixtures inside one transaction and ends with `ROLLBACK`; a failed assertion also rolls back its transaction. It checks mixed types, invalid drafts/snapshots, key isolation, ownership, revisions, freezing, copying and closure. Do not copy individual fixture statements into a committed transaction.

For repeatable authenticated Chrome and HTTP concurrency checks, explicitly select the development project and generate fresh disposable fixtures:

```powershell
$env:TORI_HOSTED_TEST_PROJECT = '<development-project-ref>'
node tests/hosted/prepare-quiz-fixture.mjs
```

The generator checks the app's configured project, creates random synthetic identities/passwords, and writes seed, cleanup and fixture files under ignored `.superpowers/sdd/2026-11-19-tori-p02-built-in-exams/`. Apply only its seed SQL to that selected development project. Never put generated credentials in Git, screenshots or test traces. The app still needs only its publishable key.

```powershell
$env:TORI_QUIZ_BROWSER_FIXTURE = '.superpowers/sdd/2026-11-19-tori-p02-built-in-exams/browser-fixture.json'
npm run test:e2e -- tests/e2e/quiz-builder.spec.ts
node tests/hosted/quiz-publication.mjs
```

The opt-in tests validate project/fixture markers. The concurrency probe uses the synthetic teacher's normal session and permits five bounded writes in the synthetic class; it does not use elevated credentials. Chrome traces are disabled for the authenticated quiz file. If testing on another local port, set `TORI_E2E_BASE_URL` to that running server's URL.

After testing, apply the generated cleanup SQL, confirm its remaining-user count is zero, and remove the generated fixture/seed files before preparing another fixture. Cleanup is restricted to the generated class and user IDs, plus the unique synthetic email suffix. Keep local reset/HTTP fixture safeguards unchanged.

## Attempt reservation checks

Attempt reservation needs a synthetic published activity and one-use readiness rows, which only privileged SQL can create:

```powershell
$env:TORI_HOSTED_TEST_PROJECT = '<development-project-ref>'
node tests/hosted/prepare-attempt-fixture.mjs
```

Apply the generated `attempt-fixture-seed.sql` to the selected development project, then run:

```powershell
$env:TORI_ATTEMPT_FIXTURE = '.superpowers/sdd/2026-11-19-tori-p02-built-in-exams/attempt-fixture.json'
node tests/hosted/attempt-start.mjs
```

The probe waits for the seed transaction because readiness expires after 60 seconds. It checks ten simultaneous starts at attempt limit 1 and a start versus republication race. Apply `attempt-fixture-cleanup.sql` afterwards and confirm zero remaining synthetic accounts. Generated credentials stay in ignored scratch files; never commit them.

## Answer finalization checks

Apply `202611190005_answer_finalization.sql`, then `202611240002_answer_validation_fix.sql`, through the SQL Editor. Then run `tests/db/answer-finalization.sql` as its own query; it ends in `ROLLBACK` and reports a failing assertion as `FAILED: <description>`.

The fixture covers stale revisions, malformed answers, duplicate submit, save after the attempt ended, late recovery kept apart from saved answers, timeout reconciliation, teacher closure with one Unclosed session event, fresh attempts after closure and other-student isolation. Statement parsing does not validate PL/pgSQL bodies, so only the hosted run counts.

Concurrent save/submit behavior needs the synthetic attempt fixture and HTTP clients:

```powershell
$env:TORI_HOSTED_TEST_PROJECT = '<development-project-ref>'
$env:TORI_ATTEMPT_FIXTURE = '.superpowers/sdd/2026-11-19-tori-p02-built-in-exams/attempt-fixture.json'
node tests/hosted/attempt-finalize.mjs
```

Apply `202611240003_deadline_job.sql` once per project to schedule `reconcile_deadlines(100)` every minute; the RPC itself stays owner-only, so no secret leaves the database.

## Grade release checks

Apply unapplied grading migrations in order: `202611190006_grading_release.sql`, `202611240004_grade_release_fix.sql`, `202611240005_grade_review_context.sql`, then `202611240006_grade_review_safety.sql`. The fix migration repairs SQLSTATE `42702` in the initial adjustment functions. The page/safety migrations add frozen context, highest released totals, teacher-only raw grades, revision conflicts and adjustment history. Do not rerun applied migrations. The current `confirm_held_points`/`adjust_grade` signatures require `expected_revision` as the fourth argument.

Run the whole updated [grade release SQL check](../tests/db/grading-release.sql) as its own query; it creates bounded synthetic fixtures in a transaction and ends with `ROLLBACK`. A failing assertion reports `FAILED: <description>`. It checks owner-only frozen review, pending/bulk safeguards, forged denominators, bounded audited adjustments, stale revisions, re-release, highest retakes and isolation. Statement parsing does not validate PL/pgSQL bodies; only hosted execution counts.

For authenticated Chrome verification:

1. Set `TORI_HOSTED_TEST_PROJECT` explicitly to the selected development project ref, matching `NEXT_PUBLIC_SUPABASE_URL`. Run `node tests/hosted/prepare-grading-fixture.mjs`.
2. Run the generated `.superpowers/sdd/2026-11-19-tori-p02-built-in-exams/grading-fixture-seed.sql` in that project's SQL Editor. The seed contains only synthetic accounts/classes/attempts. Credentials stay in ignored scratch files; do not commit or share them.
3. Set `TORI_GRADING_FIXTURE` to `.superpowers/sdd/2026-11-19-tori-p02-built-in-exams/grading-fixture.json`, then run `npm run test:e2e -- tests/e2e/grading.spec.ts`. The hosted test covers pending versus released 7/10, release of 9/10, a lower retake, stale reviews, edited-grade hiding/re-release, role isolation, raw score/key denial and narrow layouts. Traces are disabled for this suite.
4. Run the generated `grading-fixture-cleanup.sql` in the same project and confirm `remaining = 0`. Only after verified cleanup, remove those exact generated grading-fixture scratch files before preparing another run; the generator refuses to overwrite an existing fixture.

The signed-out grading check runs without the hosted fixture. A skipped authenticated test is not a passing hosted check.

## Monitoring pairing backend checks

Status: Stage 3 Task 1 backend implemented; the user confirmed its hosted migration, pairing/reservation/finalization rollback checks and real readiness pairing on 2026-11-25. Active ingestion, Chrome upload/ack/retry and after-end recovery source exist; the user confirmed hosted monitoring migrations and their rollback fixture passed, while integrated hosted Chrome delivery/recovery remains pending. Student exam entry is enabled for the testing deployment; hosted start/negative checks remain unverified.

1. In the selected **development** project's SQL Editor, apply the unapplied [`202611190007_monitoring_protocol.sql`](../supabase/migrations/202611190007_monitoring_protocol.sql) once. This adds private challenge/credential tables, service-role-only redemption/contact RPCs and an atomic binding wrapper around the existing reservation function. Do not rerun older migrations.
2. Run the whole [`tests/db/pairing.sql`](../tests/db/pairing.sql) separately. It uses bounded synthetic identities inside one transaction and ends with `ROLLBACK`. Report whether it finishes without errors or `FAILED:`; do not share challenge/credential values. Then rerun the existing `tests/db/attempt-start.sql` and `tests/db/answer-finalization.sql` rollback checks to verify reservation/finalization compatibility.
3. Before integrating the actual extension, set `SUPABASE_SERVICE_ROLE_KEY` **only** in the web server's ignored `apps/web/.env.local` (or a future server secret store). Never put it in `NEXT_PUBLIC_*`, extension configuration, browser storage, fixtures, screenshots or chat. It is used only by the server-only monitoring client. Leave this feature unconfigured until its hosted migration checks pass.
4. Set `TORI_EXTENSION_ID=micnaegjnmkjgfgfamcnbhiakoibppba`, the public ID derived from the extension manifest's public key. It must match the real extension request origin. This ID is not a credential.
5. Restart the web server after changing environment variables. Run `npm test`, `npm run typecheck`, `npm run lint`, `npm run db:syntax`, and `npm run test:e2e -- tests/e2e/pairing.spec.ts`. That Chrome file covers signed-out/website HTTP denials only. For the established webpack production-build path, use `npm run build --workspace @tori/web -- --webpack`.

Protocol/security details and remaining Chrome gates: [monitoring protocol](monitoring-protocol.md) and [ADR 0005](adr/0005-monitoring-pairing.md). On Windows PowerShell with blocked `npm.ps1`, invoke the same commands with `npm.cmd`; changing execution policy is unnecessary.

## Active monitoring ingestion checks

The user confirmed migrations `202611190008`–`202611190010` and the complete [`tests/db/monitoring-ingest.sql`](../tests/db/monitoring-ingest.sql) rollback fixture passed on the selected hosted development project. Do not reapply them there. On another explicitly approved development project, verify migration state first, apply only missing migrations in order, then run the complete rollback fixture; expect `PASS: monitoring ingestion, overflow, gaps, renewal and after-end recovery`. No local reset or Docker is needed. Integrated hosted Chrome delivery remains unverified; do not collect real observations or enable student Starts in this increment.

### Gated quiz-player increment (2026-11-29)

The [player contract](exam-player.md) describes implemented Task 4 source and its server-only application gate, which was **enabled 2026-11-30** at the user's explicit direction for a testing deployment. **Do not apply migrations automatically or re-close the gate without user direction.** The user confirmed migration `202611290001_quiz_player.sql` applied to hosted development on 2026-11-30. Do not reapply it. It adds safe Student projections and durable answer-save revisions.

The user confirmed the whole [`tests/db/quiz-player.sql`](../tests/db/quiz-player.sql) rollback fixture passed, followed by pairing, attempt-start, answer-finalization, monitoring-ingest and grading-release compatibility reruns. These SQL-role checks do not enable entry or verify authenticated browser integration. On another explicitly approved development project, first verify migration state and run complete rollback fixtures after applying only missing migrations. The answer-finalization fixture treats an exact immediately preceding save retry as idempotent; stale changed content still fails.

`npm.cmd run test:e2e -- tests/e2e/quiz-player.spec.ts` builds a synthetic browser fixture in memory with existing esbuild and exercises the real player components and unpacked Chrome extension in an isolated temporary profile. All HTTP is intercepted; no login, hosted write or production gate override occurs. Build the extension first with `npm.cmd run build:extension`. Traces are off. A controlled user-run hosted monitoring recovery test has passed separately; the hosted player/grade-release journey and offline retry also passed, though monitoring after-end delivery for the retry was not verified.

### Testing deployment (2026-11-30)

The user directed a hosted testing deployment with Student entry enabled. Configure the host with these non-secret and secret values (never commit them):

- `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `TORI_ORIGIN=https://<deployed-origin>` (bare origin, HTTPS off localhost)
- `SUPABASE_SERVICE_ROLE_KEY` (server-only; pairing/contact/recovery fail without it)
- `TORI_EXTENSION_ID=micnaegjnmkjgfgfamcnbhiakoibppba`

In the hosted Supabase dashboard, add `https://<deployed-origin>/auth/callback` to the Auth redirect allow list, or confirmation/recovery links return to the wrong host.

The extension hard-codes its origin at build time. Build it for the deployed host before testers install it:

```powershell
$env:TORI_EXTENSION_ORIGIN='https://<deployed-origin>'
npm.cmd run build:extension
```

The public unpacked ID stays the same. Loading the default localhost build on a deployed site means pairing, readiness and Start cannot work. This deployment is for testing only: Tasks 1–4 remain unchecked, and authenticated start/negative, overflow/renewal and capacity checks are unverified.

## Chrome extension development

This is a **development build with partial observation/delivery**, not a working proctor. Set `TORI_EXTENSION_ORIGIN` for a deployed host; the default build targets localhost. Readiness pairing collects no behavior or automatic updates. A validated active-attempt contact enables observation and best-effort delivery. Hosted ingestion is installed in development but integrated delivery remains unverified; do not create real monitored attempts or treat contact as delivery proof.

1. Run `npm ci`, then `npm run build:extension` at the repository root. The build uses pinned esbuild and shared safe schemas, checks the stable public ID/permissions/version and rejects server/Supabase client dependencies in the bundle graph. Chrome API types are a development dependency only.
2. In laptop Google Chrome, open `chrome://extensions`, turn on Developer mode and choose **Load unpacked**. Select the exact `apps/extension/dist` folder. Confirm ID `micnaegjnmkjgfgfamcnbhiakoibppba` and the Tori owl-face icon. No Web Store registration or fee is needed.
3. Run `npm run dev`. Open `http://127.0.0.1:3000`, not the `localhost` alias or another port. Log in as a verified Student and open **Extension setup** in the classroom navigation (`/student/extension`).
4. Click **Check extension**. It should report that extension `0.1.0` responds and is not paired in this tab. The popup should show **Not paired**, a Tori setup link and the development limitation. If installing/reloading the extension while Tori is open, reload the Tori tab too.
5. Activity-specific pairing needs valid `classId` and `activityId` query parameters (or the development context fields on the plain setup page); the server still checks enrollment and publication. Do not invent IDs or seed real students to test it. Use bounded synthetic fixtures, normal teacher/student identities, the server-only key configured privately and explicit hosted-project selection. No start action is shown and readiness alone collects no events. The `notifications` permission is now requested; denial must not stop durable observation.

After source changes, rebuild, click **Reload** for the extension in `chrome://extensions`, then reload Tori. Reload/update clears the session pairing and retry schedule, but preserves the private unsent journal; re-pair is required. Forget pairing/logout clears both. An extension `!` badge means persistence, delivery or contact is not confirmed, not a cheating finding. Remove the extension through Chrome when no longer testing; forgetting local pairing does not end an attempt.

Pairing setup troubleshooting: the plain `/student/extension` page now keeps **Pair for readiness** visible and offers development class/activity ID entry when the URL has no valid context. This does not bypass enrollment or expose a student exam start. If pairing reports missing/invalid `TORI_EXTENSION_ID`, set that non-secret variable to `micnaegjnmkjgfgfamcnbhiakoibppba` in the web app's private environment and restart the dev server. Never paste environment-file contents or elevated keys into chat. Stage-specific pairing errors distinguish configuration, origin, verified login and database challenge denial without returning raw database errors.

Repeatable real-Chrome mechanics test:

```powershell
npm.cmd run build:extension
npm.cmd run test:e2e -- tests/e2e/extension-pairing.spec.ts tests/e2e/recovery.spec.ts tests/e2e/pairing.spec.ts --workers=1
```

The extension tests load only the test build into isolated temporary Chrome profiles using the experimental pipe-only `Extensions.loadUnpacked` API (`--enable-unsafe-extension-debugging`, with Playwright's default extension-disable flag removed). They close their profiles and delete their own temporary directories afterwards. They never attach to personal Chrome, open a debug TCP port, or use Supabase accounts/keys. Installed Chrome must support this API; Chrome 158.0.8127.88 was verified. Pairing checks cover bridge/storage isolation, popup layout, identity/logout cleanup, focus, refresh, worker restart and browser-exit queue persistence. Recovery checks use response-only synthetic routes for offline buffering, stopped-worker recovery, lost acknowledgements, deduplicated retry, drain and empty-queue heartbeat. The focus-only test deliberately returns upload failures to retain its journal; no synthetic request is forwarded to the real ingestion endpoint. These tests do not verify hosted start/delivery, physical sleep/focus/notifications or capacity.

For the remaining physical checks, use the [isolated manual Chrome harness](manual-focus-check.md). It needs no dev server, hosted fixture or login and does not change the installed extension in personal Chrome. Its separate `--smoke` self-check waits for natural worker idle termination rather than forcibly killing the worker.

The complete suite passed with `npm.cmd run test:e2e -- --workers=1` (10 passed, 5 authenticated fixture cases skipped). On this laptop the default seven-worker run hit three 30-second navigation timeouts; no default timeout or worker setting was changed. Do not report the skipped authoring/grading fixtures as rerun.
