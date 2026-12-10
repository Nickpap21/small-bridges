# 0013 · Three lessons as data, and the guardian's pages for preparing one: what Milestone 2a had to decide

**Status:** Accepted (2026-12-10). Items marked *for review* are choices the design does not draw; they stand until the owner says otherwise.

## Context

Milestone 2 of the plan ("Family") holds two different kinds of work: things that need no server (two more lessons as data, the lesson list G02, preparing a lesson with a saved interest G03 → G04 → G06, opening it on this device) and things that do (accounts, pairing, sending, PostgreSQL). The first kind is reviewable on its own and is where "a lesson is data" is proved, so it was built first.

## Decisions

### Scope

1. **Milestone 2 is split.** 2a is this document. 2b is the rest of the plan's Milestone 2: sign-in, setting up the child (name forms, stage order, the keyboard), pairing, sending a package, and the PostgreSQL schema. One branch and pull request each, as before.
2. **Preparing a lesson has three pages for now, not the four of the boards.** The book page (G05) comes with the photographed page in Milestone 6; until then there is nothing on it to choose. The counter is made from the list of pages, so it reads «1 / 3» today and «1 / 4» when the page arrives.
3. **Two controls of the boards wait for Milestone 3 and are left out rather than shown switched off** *(for review)*: «Ή γράψε το με δικά σου λόγια» on G03 and «Άλλη εκδοχή» on G04. Both need the generator. Until then a guardian chooses among the family's saved interests, and every lesson has a picture the team wrote and checked for each of them (a content test fails if one is missing).

### A lesson is data

4. **«πίτα» and «πατάτα» were added as a row, a drawing and pictures, with no code.** The app reads every file in `content/`; nothing in code names a lesson, an object or a picture. The end-to-end tests walk both new lessons from the guardian's pages to the end of the bridge under the same rules as «παπί».
5. **What I had to choose for the two rows needs a teacher** *(for review)*: the other words of "find the word" («παπί, τάπα» and «ντομάτα, πίτα»), the extra syllable and letters, and the lines read in turns. The book pages of the two lessons are not known and were left empty rather than guessed; the reading board then names the book and no page.
6. **A longer word keeps the layout and gets smaller cards** *(for review)*. The boards draw a four-letter word, and «πατάτα» ran off eight of them. Cards that hold a whole word are at least as wide as drawn and grow with the word; a row that is then wider than its column is shown smaller as one piece, set before the first paint and never animated; the word to write over is written smaller between its two lines, with the room around the pen line shrinking less than the letters. A check that nothing is off the board or out of its card now runs on every board of all three lessons.

### Preparing

7. **A preparation is a picture and, once given, the guardian's approval of it.** It is a domain concept with its own rules: the guardian may put the sentence and the caption in their own words; new words pass the same checks as any draft; an approval given to other words does not carry over. The pages open in order, and an address typed by hand leads to the furthest page that can be opened.
8. **A picture the team checked still needs this guardian's approval for this child.** The team's check says the picture is sound; whether it suits the child is the guardian's call. The one exception is the lesson a new device starts with (decision 12).
9. **The guardian's side and the child's side meet in one place.** The child's side reads only sealed packages. A preparation becomes a package only through «Άνοιξέ το σε αυτή τη συσκευή», which refuses anything unapproved. Choosing another picture and stopping there changes nothing on the child's side; a test holds this.
10. **«Άνοιξέ το σε αυτή τη συσκευή» is the main button of G06 for now.** «Στείλε στο tablet του …» needs a paired tablet and arrives with 2b, above it, as drawn.
11. **The caption of «Δείχνω» is on the preview page**, under the sentence, as question 15 of the plan settled. Its label, «ΤΙ ΛΕΕΙ ΟΤΑΝ ΤΟ ΔΕΙΧΝΕΙ», is mine *(for review)*. A caption is often two short sentences, so its field has two lines of room; it is still one line of text. The tag («ΚΑΙΡΟΣ») belongs to the picture and cannot be edited.
12. **A new device starts with the class lesson and the picture the demo family uses, as the team checked it**, so the app can be tried before there is a family *(to be revisited in 2b)*. Once accounts exist, a tablet that belongs to nobody should probably hold nothing.
13. **What is wrong with a sentence is said in one plain line under it**, in the guardian's terms (the word is missing, the sentence is empty, too long, or not in Greek letters). While something is wrong «Το εγκρίνω» cannot be pressed. There is no alert, no colour of alarm, and nothing of the refused words is kept.
14. **An interest is free text from a person and is cleaned before it is kept or shown**: letters, digits and a little punctuation on one line, at most sixty characters. It is stored once, as the guardian would say it («τα τρένα»); the chip («Τρένα») and the fact row («τρένα») are derived from it.
15. **The one tap in the note opens the class lesson when it is ready, and otherwise leads to what is left to do**, which is never more than approving the picture.

### On the device

16. **Until there are accounts, the guardian's work is kept on the device**, next to the child's side, in its own table. It holds no ids of people. It moves to the server in 2b.
17. **A stored lesson is opened with the lesson's row as this version of the app has it.** A teacher's correction then arrives with an update instead of waiting for the lesson to be prepared again. The picture and its approval stay as they were; the id changes because the content did.
18. **An approval is timed to the second**, which is as fine as anyone needs to know when something was approved.

## Consequences

- The lesson-preparation module now has the shape the server will need in 2b: a preparation is what a guardian edits and approves, a package is what a tablet receives.
- `Shrink` measures the page. It is the first layout piece that does; the child's board itself is still one fixed drawing scaled as a whole.
- The picture frames of the new pictures, and the drawings of the pie and the potato, are mine and unreviewed. They follow the palette and the scene rules, and each was looked at in the gallery together with where its object hides.
