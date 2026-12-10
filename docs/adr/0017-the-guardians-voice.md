# 0017 · The guardian's voice and the worksheet: what Milestone 4 had to decide

**Status:** Accepted (2026-12-10), built in Milestone 4. The items marked *for review* stay open until the owner says otherwise. Settles deviation 4 of ADR 0002 (the object store), adjusts ADR 0003 (the package names the clips; the sounds lie beside it) and fills in the "guardian's voice clips" row of ADR 0007.

## Context

Board G08 lets a guardian record their own voice for the letters, the syllables and the word of a lesson, so that the child hears a familiar voice. Board «Φύλλο εργασίας» is the same lesson on one A4 page. Building them meant deciding what a clip belongs to, how it reaches a tablet that then has no connection, where the sound is kept and how, and what to do where the boards are silent: while a recording runs, when the microphone is closed, how a clip is removed.

## Decisions

### What a clip is

1. **A clip belongs to a sound, not to a lesson.** Its key is the kind and the text: `letter:π`, `syllable:πα`, `word:παπί`. The «π» recorded for «παπί» is the «π» of «πίτα»; a guardian records it once. A letter's key drops the accent and the final form (`ί` and `ι` are one sound, `ς` and `σ` too); syllables and words keep their accents, because «πα» and «πά» are said differently. The page of a lesson (G08) lists what that lesson needs: its letters, its syllables, its word.
2. **Sentences are never recorded.** They change with every picture. The device's voice says them, as before.
3. **A clip is a short sound file**: at most ten seconds and 256 KiB, in the format the recording device makes (AAC in MP4 where the browser can, else Opus in WebM), at 64 kbit/s. A family keeps at most 400. The server accepts `audio/mp4`, `audio/webm` and `audio/ogg`, and only when the file also begins like one. Nothing transcodes: *a clip recorded on one kind of device may not play on another* (a WebM clip on an older iPad). When a clip will not play, the device's voice says that piece instead, so a lesson never goes quiet because of it. *(for review: which tablets the children use, plan question 4)*
4. **A sound is named by its SHA-256.** The key says what a clip says; the fingerprint says which recording it is. A new recording of «πα» has the same key and another fingerprint.

### In the lesson

5. **The lesson package names its clips; the sounds lie beside it** *(adjusts 0003, which had the clips inside)*. The package (schema 2) carries, for everything the lesson can say, the family's clip: key, fingerprint, type and size. All recorded letters are named, since the keyboard of «Γράφω» has every letter; syllables and words only when the lesson says them. The fingerprints are part of what the package id is computed from, so a new recording makes a new package, exactly like a changed setting. The sound files are kept next to the package, on the device and on the server, and are fetched by fingerprint. A package holding the sounds themselves would have been re-sent whole for every new recording, and could no longer be read as text.
6. **A device puts a package in place only when it holds every sound the package names**, each one checked against its fingerprint and size. Until then it keeps the lesson it had. So a lesson on the tablet is complete, or it is the one before; it is never half there. A package of schema 1 still opens, with no clips.
7. **The child hears the guardian wherever there is a clip**: on «Ακούω», in the song, when a card is put down, when a wrong card sinks back. Where there is none, the device's voice speaks as before, and single letters stay silent as before (ADR 0011). With sound on «Χωρίς» nothing is played. Things are said one after the other in the order they were asked for, whoever says them.
8. **The default voice set of plan question 7 does not exist yet** *(for review)*. Nobody has recorded it. Until someone does, a letter the guardian has not recorded is silent, and the page says «Δεν ακούγεται ακόμη» on that row where the board says «Φωνή της συσκευής». The board's label would promise a sound that is not there.

### Keeping the sounds

9. **One port, `ObjectStore`, with three operations** (put, get, remove) and two adapters: memory, for tests and for a developer's machine, and any S3-compatible service. In production the server refuses to start without the settings of a real one.
10. **The S3 adapter signs its requests with `aws4fetch`** (one small file, no dependencies) instead of the AWS SDK. Three operations do not need a client that is hundreds of packages and is released most days; with the minimum release age the project holds (`pnpm-workspace.yaml`) that SDK would also rarely be installable. Swapping it is one file.
11. **Docker Compose runs Garage** *(settles 0002, deviation 4)*. MinIO's community edition is archived and publishes no images. Garage is a small S3-compatible server from a European non-profit, starts as one node with one flag, and makes its bucket and access key from the environment. It is reachable only from the API. *It could not be run while building (no container runtime, and its site is not reachable from the build machine): the adapter is tested against a stand-in for `fetch`, and for real only by the Compose job in CI, which sends a clip through nginx and the API into Garage and reads it back.* A real server uses its EU host's object storage; the settings are the same five.
12. **Every sound is encrypted by the API before it is stored**, with AES-256-GCM under a key derived from `SECRET_KEY`, bound to the family and the fingerprint. A file copied to another family's name does not open. The store holds no readable voice, whoever runs it. What is read back is checked against its fingerprint before it is used.
13. **Only the family reaches a sound**: a signed-in guardian, or a tablet paired with the family, and only a fingerprint the family's own list names. The answer is never cached by anything in between.

### Between devices

14. **With no account, clips stay on the device** that recorded them, like everything else, and the page says so. With an account they go to it, and the page says that instead, and that they are stored encrypted.
15. **Clips are sent one by one, and a removal is sent as a removal.** The guardian's other work goes to the account whole, newest wins. Sounds are too big for that, and two phones would wipe each other's recordings. A recording made with no connection waits and is sent later; so does a removal. When a device signs in, what it recorded before goes to the account first, then it takes what the family has.
16. **A change of voice reaches the tablet like a change of settings**: the server seals the sent lesson again, and the tablet takes it, with its sounds, the next time it opens with a connection. The child's place in the lesson is kept. A tablet that is only the child's keeps no sound its lesson does not name.
17. **Export and deletion** *(ADR 0007)*. The family's file holds every clip as sound, with what it says. Removing a clip removes its sound from the store. Deleting the account deletes the sounds first; if the store cannot be reached the account is not deleted and the guardian is told to try again, so no sound is left behind without an owner.

### The page (G08)

18. **The microphone is open only between the press that starts a recording and the press that ends it**, and is let go at once after. A recording that runs to ten seconds is ended and kept. Leaving the page ends it and keeps nothing.
19. **What the board does not draw** *(derived, for review)*: the row while recording («Γράφω. Πάτα ξανά όταν το πεις.», the button a square, every other button resting); a small «Σβήσε» on a recorded row; one plain sentence when the microphone is closed to the app, when the device cannot record, or when a recording could not be kept; a line that asks for the sound of a letter as said in class, not its name *(the wording is for a teacher to check)*; and where the recordings are kept.
20. **Two ways in**: from «Το παιδί» for the lesson on the device, and from a lesson that is ready (G06) for that lesson. The second is a row under the lesson's facts, which board G06 does not have *(for review)*.

### The worksheet

21. **The worksheet is drawn by the same code as the tablet's pictures**, from the same lesson and the picture the guardian approved, as lines to colour. The lesson's object is the same drawing, once in the picture and once small and in colour at the foot of the page; the tests that hold "identical everywhere" now include the page. On paper the lines are black where the screen's are dark blue.
22. **No worksheet before approval.** A page for a lesson whose picture is not approved leads back to preparing it.
23. **One page, one size.** Every measure on the page is a share of its width, so the small view on a phone and the printed A4 are one layout. Printing shows only the page: no app around it, no margins added. The page is reached from a lesson that is ready *(derived, for review)*; board G09's «Τύπωσε το φύλλο» comes with Milestone 5 and will lead to the same page.
24. **The faint word to write over is a drawing with a name**, not text: it is grey on purpose and would otherwise fail the contrast rule that all text must meet.

## Consequences

- The first real S3 service the owner names needs one run of the Compose check against it, and the bucket should have no public access and no versioning that would keep deleted sounds.
- Rotating `SECRET_KEY` makes stored clips unreadable, like stored provider keys (ADR 0016). A rotation needs a re-encryption step that does not exist yet.
- A guardian who records on an Android phone for an old iPad may hear the device's voice on the tablet. If that turns out to be common, the fix is transcoding on the server, which this record deliberately leaves out.
- When a default voice set is recorded, it ships as clips with the same keys, and a family's own clip simply wins.
