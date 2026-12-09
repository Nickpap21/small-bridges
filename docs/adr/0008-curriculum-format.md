# 0008 · Curriculum as a spreadsheet-shaped format with a validator

**Status:** Proposed (2026-12-09). Needs a teacher's eye on the columns before it is accepted (plan, question 10).

## Context

Only the first lessons are defined. Goals, target words and allowed letters for the rest of the book must come from a teacher, who is not a developer. Page numbers and lesson order belong to one edition of one book, and from the school year 2027–28 Greek primary schools choose among several approved textbooks.

The prototype's lesson shape is the starting point: word, article form, letters grouped by syllable, one extra syllable, three words to choose from, extra letters, goal.

## Decision

**One table per book edition, one row per lesson.** The teacher fills it in a spreadsheet; the repository stores it as CSV under `content/books/<edition-id>/lessons.csv` next to a small `book.yaml` (title, grade, edition, units).

| Column | Example | Filled by |
| --- | --- | --- |
| `unit` | 1 | teacher |
| `order` | 1 | teacher |
| `word` | παπί | teacher |
| `article` | το | teacher |
| `syllables` | πα-πί | teacher |
| `goal` | Διαβάζω «πα» και «πί». Τα ενώνω και γράφω «παπί». | teacher |
| `new_letters` | π α ι | teacher |
| `other_words` | πίτα, πανί | teacher |
| `extra_syllable` | τα | teacher |
| `extra_letters` | τ ν | teacher |
| `read_together` | Πα πα πα / Πι πι πι | teacher |
| `pages` | 10-11 | teacher |
| `object` | duck | developer (catalogue id) |

Everything else is derived, not typed: letters per syllable, allowed letters (the running total of `new_letters`), the form without accent, capitals, the list of sounds to record.

**A validator** (`pnpm curriculum:check`, also run in CI) reads the table and reports problems in plain Greek with the row and column, for example: the syllables do not spell the word; a word uses a letter the class has not met and that is not listed as extra; the accent is missing; a page range is not a range; the object is not in the catalogue. A table that fails does not build.

Later, if teachers prefer, the same table can be edited in a form inside the app; the format does not change.

## Consequences

- A teacher can add a unit without touching code. A developer adds only the drawing for a new object.
- Lessons whose word is not a thing (έλα, πάμε) do not fit "one object per lesson" yet. The format leaves `object` empty for them and they are not offered until that is decided.
- A second book is a second folder; children are linked to the edition their school uses.
