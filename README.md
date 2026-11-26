# Tori

**The Proctor Who Never Blinks**

Tori is a teacher/student exam system with built-in quizzes and untimed Google Forms monitoring. Its required Chrome extension records attempt-related behavior for teacher review. Flags do not automatically prove cheating or change grades.

## Current status

Foundation and Stage 2 source include public/account pages, class dashboards, quiz authoring, guarded attempt/finalization services and teacher/student grade pages. Hosted database and focused Chrome checks passed. Stage 3 has a pairing/contact backend, development extension and setup page; real hosted readiness pairing was user-confirmed. Local active-attempt focus observations now have unit and synthetic-server Chrome evidence; physical focus/sleep checks remain pending. Password recovery still needs repair. The student exam player, event delivery/recovery, Google integration and deployment are not built; real exam starts remain unavailable. See [current evidence and limitations](docs/implementation-progress.md).

The original [welcome preview](welcome-site/README.md) is preserved. It is separate from the application.

## Develop

Use Node 24, npm 12, installed Chrome and a Supabase Free development project. Docker is not required. Run `npm ci`, then follow the [setup guide](docs/development.md) to configure Supabase and run `npm run dev`.

Checks: `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, `npm run test:e2e`. Hosted database checks need the development-project workflow in that guide; existing fixture tests remain local-only.

## Documents

- [Progress and pending checks](docs/implementation-progress.md)
- [Short implementation plan](docs/superpowers/plans/2026-11-19-tori-implementation.md)
- [Approved design](docs/superpowers/specs/2026-11-18-tori-design.md)
- [Architecture](docs/architecture.md)
- [Documentation guide](docs/documentation-guide.md)
- [Contributor rules](AGENTS.md)

Stack: Next.js, TypeScript, Tailwind, Supabase Auth/PostgreSQL and Chrome Manifest V3. Free tiers only. The 30-student target still requires measurement.
