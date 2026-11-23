# Development setup

Updated: 2026-11-20. Use hosted Supabase through its web dashboard. Docker is not required.

## Connect Tori

1. Create or select a **Free** development project at [Supabase](https://supabase.com/dashboard). Keep automatic billing upgrades off.
2. Copy `apps/web/.env.example` to `apps/web/.env.local`. Set the project URL and publishable key from the dashboard. The app does not need a secret/service-role key. Keep keys out of Git.
3. Review existing schema/migration history. Apply `202611190001_identity.sql`, `202611190002_classes.sql`, then `202611240001_security_hardening.sql` through SQL Editor. Do not rerun an applied migration or reset the hosted database.
4. Configure hosted Auth: email/password, email confirmation, 12-character minimum passwords and current-password requirements for password-authenticated changes. Verify recovery sessions can still change passwords.
5. Set Auth Site URL to `http://127.0.0.1:3000`. Allow `http://127.0.0.1:3000/auth/callback` and `http://127.0.0.1:3000/auth/callback?next=/reset-password`. Keep `TORI_ORIGIN` consistent; adjust these together if the app uses another address.
6. With Node 24 and npm 12, run `npm ci`, then `npm run dev`. Register and test verification, login/logout and password recovery.

Hosted Auth settings are separate from `supabase/config.toml`. Editing local CLI configuration does not configure the hosted project. Versioned migrations remain the authoritative schema history when applied through the dashboard; record successful applications without credentials or real student data.

Hosted email must be checked separately. Supabase's default sender has restrictions; do not assume arbitrary student addresses can receive messages. Configure a suitable free sender before enrollment. Keep verification enabled. See the [approved budget/email rules](superpowers/specs/2026-11-18-tori-design.md#free-tier-only-budget).

## Checks

| Command | Purpose |
| --- | --- |
| `npm test` | Identity, input, redirects, logout and legacy reset safeguards. |
| `npm run typecheck` | Web/contracts TypeScript. |
| `npm run lint` | Source lint. |
| `npm run build` | Production build. |
| `npm run db:syntax` | Statement parsing; does not execute SQL functions or RLS. |
| `npm run test:e2e` | Public/account UI and anonymous guards; current tests assume an unconfigured app. |

After connection, use synthetic teacher/student accounts to test ownership, enrollment, code rotation/removal, role races and forbidden access. Check email recovery, keyboard use, long names and 200% zoom.

Existing `test:db`, `test:db:sql`, `.env.test.example` and local start/stop/reset scripts belong to the previous local setup. They are not the hosted workflow. The HTTP fixture runner intentionally rejects hosted targets: keep that protection and never give it hosted credentials. Adapt remote tests for an explicitly selected development project with bounded fixture cleanup before running them.

Hosted connection, migrations, database isolation, concurrency and authenticated dashboard flows have been verified. Recovery email arrives, but its link currently opens Login; the reset form and replacement-password login remain unverified. See [implementation progress](implementation-progress.md) before completing Stage 1.

## Welcome and toolchain

The homepage reuses `welcome-site/dist`. Web dev/build scripts generate `apps/web/public/welcome`; edit source/adapter rather than generated files. Log in opens `/login`.

Use pinned manifests and lockfile. Verified runtime: Node 24.21.0, npm 12.2.0. Chrome is needed for browser checks. If Windows reports locked native modules during `npm ci`, stop this checkout's dev/test server first.

PostgreSQL generates invite codes and keeps their HMAC key private. Preserve that key in backups; replacing it invalidates outstanding codes.

Decisions: [foundation](adr/0001-foundation.md), [hosted Supabase](adr/0002-hosted-supabase.md).
