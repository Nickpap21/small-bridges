# Content

Data the app draws and teaches from. Nothing here is code.

| Folder | What | Checked by |
| --- | --- | --- |
| `objects/` | The lesson-object catalogue: one drawing per thing a lesson's word names. | `sanitizeLessonObject` |
| `drafts/` | Hand-authored pictures and sentences for a lesson and an interest, in the same format AI drafts use. | `sanitizeScene` |
| `demo.json` | The child and lesson shown before accounts exist (Milestones 0–1). | — |

`pnpm --filter @small-bridges/content test` fails if a file would be changed by the validator, so what is stored is exactly what is drawn. Colours are palette names (see `packages/domain/src/curriculum/palette.ts`); the picture canvas is 736×488.

The curriculum table (`books/<edition>/lessons.csv`, ADR 0008) arrives in Milestone 1.
