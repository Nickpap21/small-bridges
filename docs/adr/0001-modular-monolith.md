# 0001 · Modular monolith with ports and adapters, three workspaces

**Status:** Accepted (2026-12-09)

## Context

The product has a tablet app that must run offline, a phone app for parents, and an API. The same rules (what a valid lesson is, what may reach a child, how a stage is completed) must hold on the device and on the server. The team is small and the brief asks for simplicity: no abstraction without two real uses.

## Decision

One repository, pnpm workspaces, three workspaces to start:

- `packages/domain`: pure TypeScript, five modules as folders (`curriculum`, `family`, `lesson-preparation`, `lesson-play`, `notebook`). Shared by app and API. No framework, no I/O, no clock; time and randomness are passed in. `zod` is the only runtime dependency, used for schemas.
- `apps/web`: one React + Vite PWA with two shells by route, `/paidi` for the tablet and `/gonios` for the phone. The design's "Άνοιξέ το σε αυτή τη συσκευή" needs both in one app.
- `apps/api`: one Hono process on Node, modules as folders mirroring the domain.

Each module exposes ports (interfaces) for what it needs from outside; adapters implement them at the edges (Drizzle, S3, AI SDK, Dexie, Web Speech, MediaRecorder). Module dependencies go one way (see `docs/domain.md`), enforced by a lint rule.

A new workspace is created only when something has a second consumer. UI components stay in `apps/web` until then.

## Consequences

- Domain rules are tested once and run in both places.
- The API can be split later along module folders if it ever needs to be; nothing forces that now.
- The domain depends on `zod`. Accepted: one schema definition serves AI output validation, API contracts, curriculum files and the package format, and it is a library with no I/O.
- The lesson state machine uses XState and therefore lives in `apps/web`, on top of pure domain functions that decide what a correct answer and a finished stage are.
