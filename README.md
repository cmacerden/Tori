# Tori

**The Proctor Who Never Blinks**

Tori is a planned behavior-aware online exam monitoring system for teachers and students. It combines a website, a required Chrome extension, built-in quizzes, and untimed Google Forms monitoring sessions. Teachers review recorded behavior; flags do not automatically prove cheating or change grades.

## Project status

As of 2026-11-18, the product design is approved and this workspace contains documentation only. Application code, database migrations, extension packaging, automated tests, and deployments have not been created. This folder is not currently initialized as a Git repository.

The planned stack is Next.js, TypeScript, Tailwind CSS, Supabase Auth/PostgreSQL, and a Manifest V3 Chrome extension. The initial target is 30 simultaneous students, subject to testing. Services and pilot distribution must stay within the approved free-tier-only budget.

## Start here

| Document | Purpose |
| --- | --- |
| [Documentation guide](docs/documentation-guide.md) | Reading order, document ownership, and recommended next documents. |
| [System architecture](docs/architecture.md) | Components, data boundaries, lifecycles, security, and deployment design. |
| [Agent guidance](AGENTS.md) | Instructions for automated contributors working in this repository. |
| [Approved product design](docs/superpowers/specs/2026-11-18-tori-design.md) | Authoritative version 1 scope and approved defaults. |
| [Product decisions](docs/tori-decisions.md) | Discovery decisions and historical context. |

## Development setup

There are no installation, development, or test commands yet. Add verified setup instructions here when the implementation scaffold exists; follow the approved design and architecture when creating it.

The first implementation work should establish the database/access model and website-extension contract before relying on monitoring or grading behavior. See the [recommended documentation sequence](docs/documentation-guide.md#recommended-documentation) for the supporting specifications.
