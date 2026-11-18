# Tori

**The Proctor Who Never Blinks**

Tori is a planned behavior-aware online exam monitoring system for teachers and students. It combines a website, a required Chrome extension, built-in quizzes, and untimed Google Forms monitoring sessions. Teachers review recorded behavior; flags do not automatically prove cheating or change grades.

## Project status

As of 2026-11-19, the product design is approved and this workspace contains project documentation, a phased implementation plan, and a [standalone welcome-page preview](welcome-site/README.md). The preview has static HTML/CSS/JavaScript and owl assets; its manifest records a private Sites deployment, whose current availability was not checked during planning. Authentication, enrollment, exams, monitoring, and grading are not connected. The planned application, database migrations, extension packaging, and automated tests have not been created. Git tracks the existing project on `main`, with `origin` pointing to https://github.com/cmacerden/Tori.git. Implementation is paused while the plans are committed.

The planned stack is Next.js, TypeScript, Tailwind CSS, Supabase Auth/PostgreSQL, and a Manifest V3 Chrome extension. The initial target is 30 simultaneous students, subject to testing. Services and pilot distribution must stay within the approved free-tier-only budget.

## Start here

| Document | Purpose |
| --- | --- |
| [Documentation guide](docs/documentation-guide.md) | Reading order, document ownership, and recommended next documents. |
| [Version 1 implementation plan](docs/superpowers/plans/2026-11-19-tori-implementation.md) | Inspected starting state, delivery sequence, five executable stage plans, dependencies, and verification gates. |
| [System architecture](docs/architecture.md) | Components, data boundaries, lifecycles, security, and deployment design. |
| [Agent guidance](AGENTS.md) | Instructions for automated contributors working in this repository. |
| [Approved product design](docs/superpowers/specs/2026-11-18-tori-design.md) | Authoritative version 1 scope and approved defaults. |
| [Product decisions](docs/tori-decisions.md) | Discovery decisions and historical context. |

## Development setup

There are no application installation, development, or test commands yet. The standalone preview has its own [preview instructions](welcome-site/README.md). Commands in the implementation plans are proposed scripts to create and verify during scaffolding, not commands already available in this workspace. Add verified application setup instructions here when the scaffold exists.

Start implementation with [P01: foundation, accounts, and classes](docs/superpowers/plans/2026-11-19-tori-p01-foundation.md), then follow the master plan's dependency order. Establish the database/access model and website-extension contract before relying on monitoring or grading behavior. See the [recommended documentation sequence](docs/documentation-guide.md#recommended-documentation) for supporting specifications.
