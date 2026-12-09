# 0002 · Stack, versions checked 2026-12-09, and four deviations

**Status:** Accepted (2026-12-09). Versions were re-checked at install time in Milestone 0; what changed is in [0010](0010-milestone-0-corrections.md).

## Context

The brief fixes the stack and asks that current stable versions be checked first, and that anything outdated or a poor fit be reported before it is replaced. Versions below are the `latest` tags on the npm registry on 2026-12-09. Nothing has been installed.

## Decision

Use the stack as specified.

| Part | Choice | Latest stable | Note |
| --- | --- | --- | --- |
| Runtime | Node | 26 LTS | Docker and CI use 26. `engines` allows ≥ 22.12 for local work. |
| Package manager | pnpm workspaces | 12.28 | Pinned through `packageManager`. |
| Language | TypeScript, strict | 7.0 | See deviation 1. |
| App | React + Vite | 19.3 · 8.4 | |
| PWA | vite-plugin-pwa (Workbox) | 2.0 | Supports Vite 8. |
| Lesson flow | XState | 5.33 | v6 is in beta; stay on 5. |
| Offline storage | Dexie | 4.4 | |
| API | Hono on Node | 5.0 | See deviation 2. |
| Database | PostgreSQL + Drizzle | drizzle-orm 0.45 | See deviation 3. PostgreSQL: current stable major, confirmed at install. |
| Object storage | S3-compatible | — | See deviation 4. |
| AI | AI SDK behind our own port | `ai` 7.1 | Provider packages for Anthropic, OpenAI, Google, OpenAI-compatible all current. |
| Schemas | Zod | 4.6 | Required by the AI SDK (`^4.1.8`); reused across the domain. |
| Tests | Vitest + Playwright | 5.1 · 1.65 | |
| Text | i18next + react-i18next | 27 · 18 | Greek only, in translation files. |
| Routing | React Router | 8.5 | Library mode. Not in the brief; smallest choice that fits. |

### Deviations and cautions

1. **TypeScript 7** is the native compiler, stable since July 2026. Use it, and fall back to the 6.x line only if a tool we depend on (lint, Drizzle Kit) does not support it at install time.
2. **Hono 5.0.0 was published on 2026-12-08**, one day before this check. Start on it only if `@hono/node-server` and the validator middleware already support it; otherwise start on the last 4.x and move up within Milestone 0–2. Our use of Hono is small (routing, middleware, validation), so the move is cheap either way.
3. **Drizzle 1.0 is still in beta** (`1.0.0-beta.22`). Use the stable 0.45 line. Not outdated, but expect one migration of query syntax when 1.0 lands.
4. **MinIO is no longer a sound default for "S3-compatible".** Its community edition went into maintenance mode in December 2025 and the repository was archived in 2026; images are no longer published. Production should use the EU host's managed object storage. For Docker Compose a small S3-compatible server is needed; SeaweedFS and Garage are the candidates and the choice is made in Milestone 4, when object storage is first needed. Until then Compose has no object store.

### Not chosen now

- **Authentication library.** Decided in Milestone 2 with its own record. Leaning to a maintained library for sessions and one-time codes rather than hand-rolled.
- **Monorepo task runner.** pnpm's own filtering is enough for three workspaces.

## Consequences

- Two very new majors (Hono 5, TypeScript 7) are adopted behind a checked fallback, not on trust.
- Object storage is deferred, so Milestones 0–3 have one less moving part.
