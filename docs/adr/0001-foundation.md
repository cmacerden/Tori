# ADR 0001: Foundation toolchain and trust boundaries

Date: 2026-11-19. Status: Accepted for local implementation; database verification pending.

Use npm workspaces for apps/web and packages/contracts. Pin dependencies and lockfile. Next App Router owns UI/server actions; Tailwind supplies styling; Supabase owns verified identity and PostgreSQL.

Choose TypeScript 5.9.3 while compatibility with major 7 is unproven. Use ESLint 9 because the Next React/accessibility plugins do not yet declare ESLint 10 compatibility. ESLint 9 is deprecated upstream; this is a development-only compatibility debt to revisit with plugin updates.

Keep privileged code under server-only modules. Shared contracts contain safe Zod inputs only. No elevated application database key is needed: user-scoped clients plus RLS and authorized SQL functions enforce access.

Select 12-character minimum passwords, 128-bit invite codes with HMAC-SHA256 storage, and 10 enrollment requests per account/minute. Roles are assigned once after verified login; requested-role metadata is never authority.

The local reset wrapper forces Supabase --local, rejects extra arguments and refuses nonlocal DATABASE_URL values. Integration fixtures separately restrict HTTP API targets to loopback port 54321.

Costs: workspace scripts and two environments to maintain; replacing the private database key requires rotating class codes; broader capacity, deployed quotas and Chrome monitoring still require later measurements.

Docker is absent on this machine. The user authorized writing code with database verification pending; no database-dependent task is marked complete.
Review adjustment: generate codes and their private HMAC key in PostgreSQL, not through caller-supplied digest RPC parameters. This prevents digest replay and chosen weak codes without an elevated application key. Direct authenticated calls still enforce verified identity, role, ownership and rate limits.
Superseded setup decision: [ADR 0002](0002-hosted-supabase.md), 2026-11-20. Use the hosted dashboard workflow; Docker is not required.
