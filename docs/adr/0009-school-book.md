# 0009 · The school book is referenced, never embedded

**Status:** Accepted (2026-12-09). What stage 6 plays and shows is open (plan, question 8).

## Context

Stage 6, Διαβάζω, is about the page the class read at school. The textbook is someone else's work and the brief says not to embed its pages. The design shows a double page as a dashed placeholder labelled "[ Σελίδα του βιβλίου ] Γλώσσα Α΄ · σελ. 10 · ή η φωτογραφία του γονιού", and on the parent side a choice between "from the app" and "from your own book: photograph the page".

## Decision

Stage 6 exists in two versions, chosen by the parent when preparing the lesson:

1. **Open your book.** The tablet shows the placeholder spread with the page numbers and asks the child to open the printed book at that page. This is the default and needs no content from the book.
2. **The family's photograph.** The parent photographs the page from their own copy. The photo is stored as the family's private file, included in that family's lesson package, shown only on their devices, never shared with other families or the teacher, and deleted with the lesson or the family.

A third source, **pages supplied by the app**, is implemented behind a feature flag, `book.realPages`, that is off in every environment. No page images are in the repository or any build. The flag can be turned on only for a book edition for which permission has been recorded.

The curriculum stores page numbers only. No text from the book is stored either; read-together lines are written for the app from the lesson's own syllables.

## Consequences

- The app is useful without any textbook content, and adding licensed pages later is a configuration change plus assets, not a redesign.
- With the flag off, the first option on the parent screen reads "from your book, open at page N" instead of the design's "from the app". This is the one place the shipped wording differs from the board.
- Photographed pages add a camera flow, image downscaling on the phone and private storage; that work is in Milestone 6.
