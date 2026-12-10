# 0003 · A lesson reaches the tablet as one immutable package

**Status:** Accepted (2026-12-09) See [0011](0011-milestone-1a-moving-through-a-lesson.md), items 12–14, for where the package is built in Milestone 1 and how a saved place is kept.

## Context

A lesson that has been sent to the tablet must run fully offline. Nothing AI-generated may reach the child before a parent approves it. The lesson's goal and words must not be changed by the child's interest. A six-year-old's tablet may be offline for days and the browser may evict storage.

## Decision

The unit of delivery is a **lesson package**: one versioned, self-contained, immutable document plus the binary files it references.

It contains:

- the curriculum lesson as it was when the package was built (goal, target word, syllables, allowed letters, distractors, read-together lines, book-page reference, lesson-object id);
- the approved draft (scene, sentence, caption) and the hash the approval covers;
- a snapshot of the child's settings (name forms, token, writing mode, stage order, sound and motion levels);
- every audio clip a run can play (default voice and the guardian's clips), and the photographed book page if that version was chosen;
- a schema version and a content hash.

Rules:

- Only the package builder in `lesson-preparation` can create one, and it refuses unapproved or invalid drafts and incomplete audio.
- The tablet stores packages in IndexedDB through Dexie and plays from there only. Lesson play has no network calls at all, not "network with a cache".
- Packages are never edited. A change (new interest, new voice clip, new settings) builds a new package that replaces the old one on the next sync.
- The app shell is cached by the service worker; the app asks the browser for persistent storage when a package is first stored.
- In Milestone 1, before accounts exist, one package for παπί is built at build time by the same builder and shipped with the app.

## Consequences

- "Works offline" is a property of the design, verified by one end-to-end test that goes offline after sending.
- Settings changes do not reach the tablet until it next syncs. Accepted: predictability matters more than immediacy, and the child's order must not change mid-lesson.
- Packages are a few hundred kilobytes with audio. Old packages are removed when replaced.
- The schema version makes old packages readable after app updates; a migration test covers each version bump.
