<p align="center">
  <img src="welcome-site/dist/assets/tori.svg" alt="Tori owl logo" width="150">
</p>

<h1 align="center">Tori</h1>
<p align="center"><strong>The Proctor Who Never Blinks</strong><br>
Quizzes, classes, and attempt-related monitoring for teachers and students.</p>

<p align="center">
  <a href="#explore-tori">Explore Tori</a> ·
  <a href="#get-started">Get started</a> ·
  <a href="#project-status">Project status</a> ·
  <a href="#documentation">Documentation</a>
</p>

Tori pairs a Next.js exam app with a required Chrome extension. Teachers create classes and built-in quizzes, review work, and release grades; students join classes and take quizzes. During an active attempt, the extension records observed focus changes for later review. **A flag is not a cheating verdict and does not automatically change a grade.**

## Explore Tori

Select a path to see what you can do and where to read more.

<details>
<summary><strong>I'm a teacher</strong> — create, review, release</summary>

Create a class, share its enrollment code, author a quiz with six question types, and publish it. Review submitted answers and release finalized grades. A separate late-draft review panel has been added, but its hosted migration/checks are still pending. [See the grading rules](docs/grading-rules.md) and [current implementation evidence](docs/implementation-progress.md).

</details>

<details>
<summary><strong>I'm a student</strong> — join, take, check grades</summary>

Join a class with its code. The built-in quiz player is enabled **for testing**: a verified student needs the Chrome extension paired to start or resume an attempt. Saved answers, deadlines, and grade visibility are enforced server-side. [Read the player guide](docs/exam-player.md) and [extension setup](docs/development.md#chrome-extension-development).

</details>

<details>
<summary><strong>I'm a contributor</strong> — run and verify</summary>

Start with the [development guide](docs/development.md), [architecture](docs/architecture.md), and [contributor rules](AGENTS.md). Use synthetic accounts and a Supabase Free development project; do not use real student data for checks. The [approved design](docs/superpowers/specs/2026-11-18-tori-design.md) defines version 1 scope.

</details>

## Project status

**In development; not ready for a real exam pilot.** The student player was enabled for a testing deployment, not as a claim that monitoring or deployment is complete.

| Area | Status |
| --- | --- |
| Accounts, classes, quiz authoring, attempt services, grade review/release | Implemented; focused hosted and browser checks passed |
| Built-in student player | Enabled for testing; controlled teacher/student journey passed |
| Chrome extension and monitoring | Pairing, local observation, ingestion/recovery source exist; integrated start/negative and overflow/renewal gates remain open |
| Password recovery | Broken after email delivery: the link opens Login instead of the new-password form |
| Google Forms integration, teacher monitoring reports, 30-student capacity | Pending / unverified |

See [progress and outstanding checks](docs/implementation-progress.md) for the evidence behind these labels. The [welcome-page preview](welcome-site/README.md) is preserved separately; it is not a connected demo.

## Get started

Use **Node 24**, **npm 12**, Chrome, and a **Supabase Free** development project. Docker is not required.

1. Follow the [development setup](docs/development.md#connect-tori) for environment variables, hosted migrations, and Auth settings. Do not rerun applied migrations or commit credentials.
2. Install dependencies and run the web app:

   ```sh
   npm ci
   npm run dev
   ```

3. For extension testing, follow the [Chrome extension instructions](docs/development.md#chrome-extension-development) and run `npm run build:extension`. A deployed origin requires a matching extension build.

Run `npm test`, `npm run typecheck`, `npm run lint`, and `npm run build` for local checks; browser and hosted checks require the setup described in the [development guide](docs/development.md#checks).

## Documentation

- [Approved product design](docs/superpowers/specs/2026-11-18-tori-design.md) · [Architecture](docs/architecture.md)
- [Implementation progress](docs/implementation-progress.md) · [Development setup](docs/development.md)
- [Monitoring protocol](docs/monitoring-protocol.md) · [Security and privacy](docs/security-and-privacy.md)
- [Documentation guide](docs/documentation-guide.md) · [Contributor rules](AGENTS.md)

Built with Next.js, TypeScript, Tailwind CSS, Supabase Auth/PostgreSQL, and a Manifest V3 Chrome extension. Free tiers only.
