# Plan

Status: **Milestones 0 to 3 merged; Milestone 4 built**, waiting for review. The open questions at the end were answered with "the defaults are fine" on 2026-12-09, so each one now stands as its stated default.

## Where things stand

- `docs/handoff/` was not in the repository. It has been rebuilt from the two source artifacts (see `docs/handoff/README.md`). All 19 child boards, 9 parent boards, the A4 worksheet and the prototype have been read in full.
- Stack versions were checked on 2026-12-09 (ADR 0002) and again at install time (ADR 0010).
- Milestone 0 is on the branch `milestone/0-foundations`: the component gallery, the start screen, the parent's notebook shell, the scene renderer, the API health endpoints, Docker Compose and CI.

## What the design settles

Taken from the boards, and binding:

- **Layout, child (1180×820 landscape).** Top: the bridge (start bank, eight planks with icon and label, end bank with flag). The lesson object stands on the current plank; crossed planks turn to wood with two pins; the active plank is yellow and carries small dashes for steps inside a stage. Left: the picture in a white card frame, the child's token and name, and a round "Άκου ξανά" button that repeats the instruction. Right: one instruction as a heading and the work area. In stages that work on the picture itself (Βλέπω, colouring, puzzle, Παίζω, Δείχνω) the picture is large and the controls move to a right-hand column.
- **Materials.** Warm paper background, cards with stacked paper edges and soft shadows, recessed trays and slots, slightly rotated loose cards. Palette and shadows are fixed tokens (ink `#263247`, paper `#FFFDF8`, green `#3E6B57`, yellow `#F2BD3C`, terracotta `#C95F45`, kraft `#D8B88A`, blue `#4F8FA3`, sky `#BFD6DC`, sage `#7FA58E`). Typeface for interface text: Manrope.
- **Wrong answer.** The chosen card sinks into the tray, loses its shadow and greys, shows a small speaker, and the app says that word. Nothing else changes. No sound effect.
- **Right answer.** The card is in its slot. After the third step of Λύνω: "Έφτιαξες τη λέξη." with the word on a card and one button to the next stage. No effects.
- **End.** "Τέλος για σήμερα. Γεια σου, Γιάννη." and one button, "Κλείσε". The lesson object stands at the flag.
- **Parent (390×844).** A notebook: green cover strip with token, name and date; pages; three index tabs at the bottom (Σημειώσεις, Μαθήματα, Το παιδί). Preparing a lesson is four numbered pages: what they love → preview and approve → book page → ready and send.
- **Worksheet (A4, black on white).** Name line, lesson reference, the picture as outlines to colour, tracing line, join the syllables, circle the word, two writing lines.

## Where the design and the brief differ

| # | Design | Brief | Proposed resolution |
| --- | --- | --- | --- |
| 1 | G05 offers the book page "Από την εφαρμογή" as the default. | Do not embed textbook pages. Real pages behind a flag that is off. | With the flag off, the first option reads "Από το βιβλίο σας · ανοίξτε στη σελ. 10–11" and stage 6 shows the page-number placeholder exactly as drawn in P06a. The "from the app" option exists only behind the flag. |
| 2 | G02 lists seven words in unit 1 (παπί, πίτα, πατάτα, τόπι, έλα, πανί, πάμε). | First unit: παπί, πίτα, πατάτα. | Build the three. The list screen is data-driven, so more appear when a teacher adds them. Two of the seven are verbs with no object to draw: question 10. |
| 3 | Lesson words are set in Manrope, whose α is the two-storey form. | Known gap: no free typeface matches the school book's α and γ. | Question 5. |
| 4 | Writing mode "Πλήκτρα" exists in G07; there is no child board for it. Several other screens are also not drawn. | — | Question 14. |
| 5 | P08 shows a caption with a tag (ΚΑΙΡΟΣ). G04 lets the parent review the sentence only. | Nothing AI-generated reaches the child unapproved. | The preview page shows and lets the parent edit the caption too. Question 16. |

Interpretation recorded for later reference: the terracotta ΚΑΙΡΟΣ block in P08 is a labelled tag on a caption strip, not a left accent bar. No other element in the design comes close to that rule.

## Architecture in one page

Details in `docs/domain.md` and `docs/adr/`.

```
apps/web        React + Vite PWA. One app, two shells: /paidi (tablet), /gonios (phone).
apps/api        Hono on Node. One process. Modules as folders.
packages/domain Pure TypeScript shared by both. Five modules. Written test-first.
content/        Curriculum data files and the lesson-object catalogue.
```

- A lesson reaches the tablet as one immutable **lesson package** stored in IndexedDB (Dexie). A run needs nothing else, so it works offline by construction (ADR 0003).
- Pictures are **data drawn by the app**. Hand-authored scenes and AI scenes go through the same validator and renderer (ADR 0004).
- AI sits behind one port, `LessonGenerator`. Its output is untrusted input (ADR 0005).
- The lesson flow is one XState machine built from the child's stage order (ADR 0006).
- Children's data: minimum, EU, no third-party requests at runtime, export and deletion at the family boundary (ADR 0007).
- Curriculum is a spreadsheet-shaped data format a teacher can fill in, checked by a validator that explains errors in plain language (ADR 0008).
- The school book is referenced, never embedded (ADR 0009).

## How the rules are tested

The non-negotiable rules become automated checks from Milestone 0, so they cannot regress quietly.

| Rule | Check |
| --- | --- |
| No timers, scores, streaks | Domain types have no such fields; a test fails if the run model gains a count or a duration. |
| No looping motion; motion can be turned off | Stylelint forbids `infinite`. All motion goes through one motion token set keyed by the child's motion level and `prefers-reduced-motion`. Playwright runs each stage at `still` and asserts no running animations. |
| No failure sounds | The audio port accepts only speech clips (letter, syllable, word, instruction). There is no effects channel. |
| No left accent bars | Stylelint forbids `border-left`/`border-inline-start` used as a highlight and a visual check runs on the component gallery. |
| Greek text only in translation files | Lint forbids string literals with Greek letters in components. |
| Nothing unapproved reaches the child | Domain invariant with tests; the package builder is the only way to create a package. |
| AI output validated | Property-style tests feed the validator hostile input (script, oversized, off-canvas, bad path grammar, wrong word). |
| Offline after sending | Playwright sends a lesson, sets the browser offline, reloads, and plays every stage. |
| No third-party requests | Playwright fails any test in which the page requests another origin. Fonts are self-hosted. |
| Same lesson object everywhere | One catalogue entry; a test renders the object in picture, exercise, puzzle, colouring and worksheet and compares the path data. |

Test layers: Vitest for the domain and the lesson machine (written first), contract tests for each `LessonGenerator` adapter against recorded responses (no live AI calls in CI), Playwright end-to-end for every stage at 1180×820 and every parent screen at 390×844, axe accessibility checks on every screen.

## Milestones

Each milestone is one branch and one pull request, ends in a preview you can open, and is done only when its tests pass in CI. I ask before merging. After each one you get the link and a short note: what works, what is stubbed, what I verified, what I could not.

The suggested list is kept, with three changes: Milestone 1 is split in two because it holds 17 of the 19 child screens; sound and motion levels are built into the base components from the start (Milestone 6 audits them instead of adding them); two more lessons arrive in Milestone 2 as data only, to prove a lesson is data. Milestone 2 was later split in two as well (ADR 0013).

### 0 · Foundations
**You can open:** a component gallery in direction Γ at tablet and phone size, and the bridge start screen (Αρχή) with static data.

- Monorepo (pnpm workspaces), TypeScript strict, lint with the layer and rule checks above, Vitest, Playwright, CI on GitHub Actions.
- Design tokens (colour, type, shadow, radius, motion per level) and base components: paper card, tile, tray and slot, picture frame, bridge with planks, round and pill buttons, token badge, notebook shell with tabs, sticky note, segmented control.
- Self-hosted fonts. Translation files with the Greek text from the boards.
- Scene renderer and validator with the παπί scene hand-authored as data; lesson-object catalogue with the duck.
- Docker Compose: web, api, PostgreSQL. API has a health endpoint only.
- First preview deploy. **Not done:** no EU host is named yet (question 3), so this milestone is shown with screenshots and a recording, and Compose is checked in CI.

### 1a · παπί, first half
**You can open:** Αρχή → Βλέπω → Ακούω → Λύνω (all three steps, wrong-answer state, "the word is made") → Γράφω (finger and cards), on a tablet, offline, no account.

- Domain test-first: curriculum lesson schema, lesson package, stage order, exercise logic for `see`, `listen`, `solve`, `write`.
- Lesson machine (XState) with tests for every path, including leaving and resuming mid-lesson.
- Speaker port with the device voice; sound level respected. Drag-or-tap for every card interaction, as in the prototype.
- Installable PWA; the package is seeded on first load and cached.
- **Built.** What had to be decided along the way is in ADR 0011. Single letters stay silent until recorded clips exist (Milestone 4). The curriculum table is JSON; the CSV and its Greek checker come with Milestone 2.

### 1b · παπί, second half
**You can open:** the whole lesson end to end: Φτιάχνω (choose; colouring; puzzle; song) → Διαβάζω ("open page 10–11 of your book", listen, read in turns with recording kept on the device) → Παίζω → Δείχνω → Τέλος.

- Colouring and puzzle are generated from the scene data, so they match the picture by construction.
- Recording through a Recorder port; recordings stay on the device in this milestone.
- End-to-end offline test of the full lesson.
- **Built.** What had to be decided along the way is in ADR 0012. The chant uses the device voice until recorded clips exist (Milestone 4). The grown-up in «Διαβάζουμε μαζί» is «Η μαμά» until the family has accounts (Milestone 2). The photographed book page is not built; it comes with the parent's side, behind its flag. Nothing is written into the parent's notebook after the lesson yet (Milestone 5).

### 2a · Three lessons, and preparing one
**You can open:** on a phone, the lesson list (G02); choose what the child loves (G03), see the picture and its words, change the words, approve (G04), and open the lesson on the same device (G06). On the tablet, «πίτα» and «πατάτα» from Αρχή to Τέλος.

- Lessons πίτα and πατάτα added as data, with two more catalogue objects and hand-written pictures for the three saved interests.
- Domain test-first: a preparation (picture plus approval), the guardian's own words, interests.
- **Built.** Milestone 2 was split in two so that the part that needs no server can be reviewed on its own; what had to be decided is in ADR 0013. Typing an interest and «Άλλη εκδοχή» wait for the generator (Milestone 3). The book-page step (G05) waits for Milestone 6. The other words and the lines of the two new lessons, and their book pages, need a teacher.

### 2b · Setting up the child
**You can open:** on a phone, from «Το παιδί» (G07): the child's name with the forms Greek gives it, and the order of the steps. On the tablet, «Γράφω» with keys.

- Domain test-first: the forms of a name as a suggestion, moving a stage, writing a word key by key.
- Three screens the design does not draw, derived in direction Γ for approval.
- **Built.** Split from the rest of Milestone 2 because it needs no server; what had to be decided is in ADR 0014. The rules that suggest a name's forms, and writing the accent for the child, need a teacher.

### 2c · Family
**You can open:** on a phone, sign in and send a prepared lesson to a paired tablet (G06); on the tablet, receive and play it offline.

- Accounts for guardians: email with a one-time code, behind a mailer port.
- Pairing phone and tablet; sending a package.
- PostgreSQL schema with Drizzle and migrations. The guardian's work and the child's profile move from the device to the server.
- **Built.** What had to be decided is in ADR 0015. An account is optional: a device without one works as before and never calls the server. Export and deletion came with the data instead of waiting for Milestone 6. Two things differ from what was planned and are for review: the sign-in is our own small one, not a library, and the tablet shows the pairing code for the guardian to type (ADR 0007 had it the other way round). No mail service is named yet, so real mail has only been sent to a catcher. Inviting a second guardian and a teacher waits for Milestone 5. Before real families use it, a qualified person has to write the privacy notice and the impact assessment.

### 3 · Interest and AI
**You can open:** type an interest (G03), get a generated picture and sentence, preview, edit, ask for another version, approve (G04), send.

- `LessonGenerator` port with adapters for Anthropic, OpenAI, Google and OpenAI-compatible endpoints through the AI SDK; a deterministic fake for CI and previews.
- Validation, limits, and the approval invariant end to end. In-progress, refusal and failure states.
- Owner key with a per-family usage cap; advanced setting for the family's own key, encrypted at rest and never returned.
- **Built.** What had to be decided is in ADR 0016. A guardian writes what the child loves, gets a picture with its sentence and caption to look at, changes the words, asks for another version, approves and sends. A picture is taken whole or refused; it arrives unapproved on the server and on the device. Twenty pictures a day for a family on the owner's key, or the family's own key, encrypted and never shown again. **Not verified:** no provider key was available, so no real model was ever asked. The four providers are tested against answers written by hand in each one's published format, and everything a person can open runs on a stand-in that draws the same hill, tree, house and sun. The first run with a real key needs watching. **For the owner to decide:** which provider, and where it runs. Anthropic's own API has no EU-only inference (question 12 assumed it might); the choices are in ADR 0016, decision 16. Pictures in the guardian's own words need the family's account.

### 4 · Voice and worksheet
**You can open:** record your voice for each letter, syllable and word (G08) and hear it on the tablet; print the A4 worksheet.

- Object storage introduced here (first real need). Clips travel inside the lesson package.
- Worksheet rendered from the same scene and lesson data, print stylesheet for A4.
- **Built.** What had to be decided is in ADR 0017. A guardian records a letter, a syllable or the word with two presses, hears it, records it again or removes it; the child hears it in the lesson wherever there is one, with no connection, and the device's voice everywhere else. With an account the clips are kept encrypted in object storage and reach the paired tablet together with the lesson; they are in the export and go with the account. The worksheet of a ready lesson is one A4 page with the approved picture as lines to colour. Three things differ from what was planned: the clips are named by the package and lie beside it, not inside it; Compose runs Garage, because MinIO's community edition is gone (ADR 0002 said the choice would be made here); and the default voice set of question 7 does not exist, so a letter nobody recorded stays silent. **Not verified:** recording and playback on a real tablet or phone (only in a desktop browser with a stand-in microphone); a clip recorded on one kind of device played on another; a real printer (only the PDF a browser makes); Garage on this machine (only in CI). **For the owner to decide:** who records the default voice (question 7), and which tablets the children use (question 4), which decides whether sounds need converting.

### 5 · Notebook
**You can open:** as a teacher, accept an invitation and write today's note; as a parent, see it (G01) and open that lesson in one tap; after the lesson, see the home entry (G09) and write to the teacher.

### 6 · Finish
**You can open:** a release candidate.

- Stage 6 with a photographed page (G05); real pages behind the off flag.
- Sensory settings audit, accessibility pass (WCAG 2.2 AA, screen reader, switch and keyboard access), install and offline polish (update flow, storage persistence, low-storage handling).
- Data export and deletion. Security review. A data-protection summary you can hand to a professional for the impact assessment.

## Known gaps

1. **Letter shapes (α, γ).** Three options, in question 5. Recommended: keep Manrope for interface text and draw our own school letters for lesson text as stroke skeletons, which finger tracing needs anyway.
2. **Stage 7 game.** Designed as hide-and-seek; needs confirmation (question 6).
3. **Rest of the book.** Goals and allowed letters need a teacher. The format is a spreadsheet with one row per lesson and a validator (ADR 0008). From 2027–28 Greek primary schools choose among several approved textbooks, so the format is keyed by book edition from the start.
4. **Legal.** This plan covers the engineering side of data protection. A privacy notice, the lawful basis for teacher access, and the impact assessment need a qualified person. I can prepare the technical inputs; I cannot sign them off.

## Open questions

Each has a recommended default. "Defaults are fine" is a complete answer; so is a list of the numbers you want changed.

**Needed before Milestone 0 and 1**

1. **Sources.** The repository was empty, so I rebuilt `docs/handoff/` from your two artifacts. Are those the right and complete sources, or does your local folder hold more (notes, motion specs)? The repository is public, so these files are now public with it. Is that intended?
2. **Branches.** There is no `main`. May I create `main` from the planning commit as the base for pull requests, and one `milestone/…` branch per milestone? *Default: yes.*
3. **Previews and hosting.** Where should previews and, later, production run? The Toft server I can see has 1 core and 2 GB and is already over-allocated, and I cannot see its region. *Default: you give me an EU host (or more Toft capacity in the EU); until then I verify locally and in CI and attach screenshots and a recording instead of a link.*
4. **The tablet.** Which tablet and system will children use (iPad or Android, roughly which model)? This decides how recording, the device voice and offline storage behave. *Default: build for both, test on iPad Safari and Android Chrome sizes, treat "installed to the home screen" as required.*
5. **Letter shapes.** (a) Our own stroke-drawn school letters for lesson text, Manrope for the interface; a teacher reviews the shapes; letters arrive unit by unit. (b) Didact Gothic for lesson text: free, made for early readers, one weight only, so words look lighter than in the design. (c) Keep Manrope and accept the mismatch. *Default: (a), with (b) as the fallback for any letter not yet drawn.* Either way I need a clear reference for the book's α and γ.
6. **Stage 7.** As designed: the lesson object hides behind something in the picture; the child taps things, each lifts gently; when found, the app says the word. No wrong answers, no rounds. Confirm, or say what it should be. *Default: build as designed.*
7. **The default voice.** Letter sounds cannot come from a device voice (it says the letter's name, not its sound), and Greek device voices are missing on some Android tablets. *Default: you or a teacher record one default voice set for the curriculum (letters, syllables, words, instructions) that ships with the app; the parent's recordings replace it; the device voice is used only for names of things in AI pictures.* Who can record it?
8. **Stage 6 content.** With no book content in the app, what does "Άκου τη σελίδα" play, and where do the turn-taking lines (Πα πα πα / Πι πι πι) come from? *Default: the lines are written by us per lesson from its syllables (lesson data, not book text); "listen" plays those lines; the book itself stays on the table.*
9. **The song.** *Default: a steady spoken chant of the lesson's syllables in the pattern shown, using the voice clips, with play, pause and "from the start". No music.*

**Can wait until the milestone that needs them; I proceed on the default**

10. **Lessons (M2).** Three lessons or seven? For έλα and πάμε there is no object to draw. Which edition of the book does the school use this year, and who is the teacher who reviews curriculum data? *Default: three lessons now, current Γλώσσα Α΄ edition, verbs wait for a teacher.*
11. **The child's recordings (M4/M5).** G09 plays the reading recording on the parent's phone, so it must leave the tablet. *Default: stored in the EU for the family only, encrypted, deleted automatically after 30 days, never shared with the teacher unless the parent sends it.*
12. **AI and data location (M3).** The parent's interest text goes to the AI provider; the child's name never does. Is processing outside the EU acceptable for that text, or must inference stay in an EU region? Which provider will the owner key be for? *Default: the provider you already hold a key for, EU-region inference where that provider offers it, the parent told plainly what is sent.*
13. **Parent sign-in (M2).** *Default: email with a one-time code, nothing else collected.* Which service sends the email?
14. **Screens the design does not cover.** Keyboard writing, stage order, name editing, sign-in, pairing, the teacher's side, AI settings, export and deletion, recording and generation states. *Default: I derive them in direction Γ and show them in the preview for your approval.*
15. **The child's name in sentences.** "Γεια σου, Γιάννη!", "του Γιάννη", "ο Γιάννης" need the vocative, the genitive and the article. *Default: the app suggests the forms from the name and the parent can correct them; ο/η is asked once.*
16. **The caption in Δείχνω.** *Default: generated with the picture and shown on the preview page for approval, editable like the sentence.*
