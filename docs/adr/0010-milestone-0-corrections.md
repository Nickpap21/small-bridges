# 0010 · What building Milestone 0 corrected, and four small decisions

**Status:** Accepted (2026-12-09)

## Context

ADR 0002 and 0004 were written before any code. Installing and building showed where they were wrong. Records are not rewritten, so the corrections are here.

## Corrections

1. **TypeScript 6.0, not 7.0** (corrects 0002). `typescript-eslint` 8.75 supports TypeScript below 6.1 only. This is the fallback 0002 named. We move to 7 when the linter supports it; nothing in our code depends on the difference.
2. **Hono 5.0 is used** (confirms 0002). `@hono/node-server` 2.1 and the validator middleware both accept it.
3. **The scene canvas is 736×488, not 800×450** (corrects 0004). The picture window on the boards is 368×244; the canvas is exactly twice that, so a scene fills the frame with no cropping.
4. **pnpm is installed with npm in the Docker image.** Node 26 no longer ships Corepack.

## Decisions

5. **The child's screen is one fixed 1180×820 board, scaled as a whole** to fit the tablet. Nothing reflows between tablets, so a button is never in a new place. The parent's side is ordinary responsive layout.
6. **One content policy, in one file** (`deploy/csp.conf`). nginx sends it, and the end-to-end tests run the built app under the same line. It allows scripts, styles, fonts, images, sound and requests from our own server only, which makes "no third parties" something the browser enforces. It caught its first problem the day it was added (fonts inlined as `data:` URLs).
7. **nginx keeps no access log.** It would hold IP addresses and page addresses, and nothing needs them yet. If abuse protection needs them later, that is a new decision with a retention period.
8. **Install scripts of dependencies do not run** unless listed in `pnpm-workspace.yaml`. None is listed.

## Consequences

- School letters (`packages/domain/src/curriculum/letters.ts`) exist for α, ι, ν, π, τ and the accented ά, ί. They are a first drawing and wait for a teacher's review. A word with any other letter is set whole in Didact Gothic.
- Docker Hub rate limits can fail the Compose job in CI for reasons that are not ours. If that becomes frequent, the base images are mirrored.
