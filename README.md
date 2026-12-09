# Μικρές Γέφυρες (Small Bridges)

A learning app for children on the autism spectrum in Greek primary school. A child works on the same lesson goal as their class, through something they already love. The interest changes the picture and the story, never the goal or the words.

Status: Milestone 0 (foundations). There is a component gallery, the first screen of a lesson, and the shell of the parent's notebook, all with one example child and lesson. No accounts, no stored data, no AI yet.

- [Plan, milestones and open questions](docs/plan.md)
- [Domain glossary and module boundaries](docs/domain.md)
- [Architecture decisions](docs/adr/README.md)
- [Handoff sources: design and prototype](docs/handoff/README.md)

## Run it

Needs Node 22.12 or newer (26 is what CI and the images use) and pnpm 12.

```bash
pnpm install
```

```bash
pnpm dev
```

The app is at http://localhost:5173. `/paidi` is the child's side (made for a tablet in landscape), `/gonios` the parent's notebook (made for a phone), `/gallery` every component on one page. The API needs `DATABASE_URL`; without a database, run only the app with `pnpm --filter @small-bridges/web dev`.

The whole system in containers (app behind nginx, API, PostgreSQL):

```bash
cp .env.example .env
```

```bash
docker compose up --build --wait
```

Then open http://localhost:8080.

## Check it

```bash
pnpm check
```

runs lint, types, unit tests and the build. End-to-end tests run against the built app at tablet and phone size:

```bash
pnpm build && pnpm e2e
```

The first time, install the test browser with `pnpm --filter @small-bridges/web exec playwright install chromium`.

## Where things are

| Path | What |
| --- | --- |
| `packages/domain` | The rules, in plain TypeScript: stages and the bridge, scene and lesson-object validation, school letters. No framework, no I/O. |
| `content` | Lesson objects and hand-authored pictures as data, checked by the same validators. |
| `apps/web` | The app (React, Vite). `src/ui` are the paper components, `src/scene` draws pictures, `src/i18n/locales/el.json` holds all interface text. |
| `apps/api` | The API (Hono). Health and readiness endpoints only, so far. |
| `deploy` | nginx configuration and the content policy. |
| `docs` | Plan, domain, decisions, and the handoff sources. |

Some project rules are enforced by the tools, not by review: the linter keeps the domain pure and interface text out of components; the style linter refuses looping animations, left-side accent bars and colours that are not design tokens; the end-to-end tests check every page for requests to other servers, motion that starts by itself, and accessibility.
