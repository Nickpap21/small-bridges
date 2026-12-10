# Content

Data the app draws and teaches from. Nothing here is code.

| Folder | What | Checked by |
| --- | --- | --- |
| `objects/` | The lesson-object catalogue: one drawing per thing a lesson's word names. | `sanitizeLessonObject` |
| `books/<edition>/lessons.json` | The curriculum table: one row per lesson, every cell a string, columns as in ADR 0008. | `parseLessonRow` |
| `books/<edition>/book.json` | The book's title and the titles of its units. | — |
| `drafts/` | Hand-authored pictures and sentences for a lesson and an interest, in the same format AI drafts use. `reviewed` is when a person on the team checked it; that is its approval. | `parseDraft` |
| `demo.json` | The child and the teacher's note shown before accounts exist (Milestones 0–1). | `sanitizeChildSettings` |

`pnpm --filter @small-bridges/content test` fails if a file would be changed by the validator, so what is stored is exactly what is drawn. Colours are palette names (see `packages/domain/src/curriculum/palette.ts`); the picture canvas is 736×488.

The curriculum table is JSON for now. The CSV a teacher fills in, and the checker that explains problems in Greek (ADR 0008), arrive in Milestone 2; the columns and the validator are already the ones it will use.
