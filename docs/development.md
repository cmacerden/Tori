# Local development

Status: Foundation code is in progress. Database and email flows require Docker verification.

## Prerequisites

- Node 24 (verified: 24.21.0), npm 12 (verified: 12.2.0).
- Google Chrome for browser checks.
- Docker Desktop running Linux containers for local Supabase.

## Start

1. Run `npm ci` in the repository root.
2. With Docker running, run `npm run db:start`, then `npm run db:status`.
3. Copy `apps/web/.env.example` to `apps/web/.env.local`. Set the local publishable/anon key from the status output. Keep the URL and origin local.
4. Run `npm run db:reset` to apply migrations to local Supabase. This deletes local test data. The wrapper rejects nonlocal targets and extra arguments.
5. Run `npm run dev`, then open http://127.0.0.1:3000.
6. Register and open the local email inbox at http://127.0.0.1:54324. Verify in the same browser used to register, then log in and confirm your role.

Passwords need 12 characters. Verification remains enabled. Password reset links also arrive in the local inbox. No real mail is sent by the local inbox.

The application renders its public/account pages without Supabase keys, but private routes redirect to a setup notice. Set environment variables before building or starting the connected application. Do not commit status output or keys.

## Checks

| Command | Purpose |
| --- | --- |
| `npm test` | Input, identity, redirect, code generation, local-reset boundaries. |
| `npm run typecheck` | Web and shared contract TypeScript. |
| `npm run lint` | Source lint. |
| `npm run build` | Production web build. |
| `npm run test:e2e` | Installed Chrome: public/account UI and anonymous route guards. |
| `npm run test:db` | Real local Supabase: role races, ownership, RLS, enrollment, code rotation, removal and rate limits. |

For database checks, copy `.env.test.example` to `.env.test.local` and set **local** anon/service-role keys. The runner refuses hosted targets. The service-role key is only for synthetic fixture creation/cleanup; application code never uses it.

Database tests do not replace browser verification of email confirmation/reset, authenticated dashboards, create/join/rotate/remove, long names, keyboard use and 200% zoom. Those checks remain pending until local Supabase runs.

`npm run db:stop` stops local services. The CLI is a project dependency; avoid global or remote reset commands.

## Toolchain

Pinned in manifests and lockfile: Next 16.4.6, React 19.3.1, TypeScript 5.9.3, Tailwind 4.3.5, Supabase CLI 3.2.0, Supabase SSR 0.12.7, Supabase JS 2.119.1, Vitest 5.1.1 and Playwright 1.65.1. See [ADR 0001](adr/0001-foundation.md).

No extension, quiz engine, Google integration, hosted SMTP or deployed exam system is implemented yet.
## Welcome page

The existing welcome-site/dist files are the homepage source. Web predev/prebuild generates apps/web/public/welcome; do not edit that generated directory. The adapter adds account navigation while preserving the design and preview interactions. The homepage uses a Next rewrite to keep its styling separate from account/dashboard pages.

If npm ci reports a locked native Windows module, stop this checkout's running dev/test server before retrying.
Invite generation and HMAC verification run inside PostgreSQL using a private database-generated key. No application code secret is required. The private key must be preserved with database backups; replacing it invalidates outstanding class codes.

Additional checks: npm run db:syntax parses statement syntax without Docker (not SQL function-body/RLS execution). After local startup/reset, run npm run test:db:sql for controlled authenticated-unverified and stored-digest replay tests, and npm run test:db for HTTP integration/recovery checks.

The local Auth config requires the current password for password-authenticated password changes. Email recovery sessions may set a replacement. Both outcomes still require the live recovery test before accepting the account flow.