# 0011 · How the child moves through a lesson, and what Milestone 1a had to decide

**Status:** Accepted (2026-12-10). Items marked *for review* are choices the design does not draw; they stand until the owner says otherwise.

## Context

The design draws each board of the lesson but not how one becomes the next, and it draws no way back. The prototype moved on with timers (700 ms after a right answer, 2.6 s on the last step), which the rules forbid. ADR 0006 named the events before any screen existed. Building the first half of «παπί» settled the following. Records are not rewritten, so what differs from 0003 and 0006 is said here.

## Decisions

### Moving

1. **Nothing moves on by itself.** When the child has finished what is on a board, a green «Πάμε» button appears in the right column, under the exercise, and waits. Between stages it names where it leads («Πάμε στο «Ακούω»»), as on board P03e. There is one exception: placing the last letter in «Βάλε τα γράμματα στη σειρά» shows the word made (P03e) at once, because that touch is what makes the word.
2. **Walking back is touching a plank already crossed** *(for review)*. This replaces the `BACK` event of 0006. Nothing is lost by going back; forward is only by «Πάμε». On the far bank there is no way back: the end is the end.
3. **«Κλείσε» puts the lesson away.** It returns to the start board with nothing on the table, so the lesson can be done again another day.
4. **Events are named for what the child did**: `START`, `TOUCH`, `HEAR`, `CHOOSE`, `PLACE`, `TRACED`, `ERASE`, `NEXT`, `GO_TO`, `CLOSE`. «Άκου ξανά» changes nothing, so it is not an event; the screen asks the voice directly.
5. **Stages without activities yet** (Φτιάχνω, Διαβάζω, Παίζω, Δείχνω) are planks that can be crossed, with a board that says so in one line. The bridge can be walked to its end from the first day.

### Speaking

6. **A new touch interrupts; a new board waits its turn.** What the child touches is said at once and cuts off whatever was being said. The line of a board the child arrives on is said after anything still being said, so «παπί» and then «Έφτιαξες τη λέξη.» are both heard.
7. **Single letters are silent with the device voice** *(for review)*. A tablet's voice says a letter's name («πι»), not its sound, which is not what the class says. Letters light up and stay silent until recorded clips exist (Milestone 4). Syllables, words and sentences are spoken.

### Touching and writing

8. **In the picture, the drawing under the finger decides**, not the ring around it, because rings overlap where things stand close (the umbrella and the duck). A touch inside a ring but beside the drawing means that ring's thing; between two rings, the nearer middle. Each ring is also a real button for keyboard and screen reader.
9. **A letter counts as written when the finger has covered most of its pen line** (70% of it within a fingertip's width), in any direction and order, and only if most of the child's line (60%) lies on letters, so scribbling over the card writes nothing. Written letters are remembered when the tablet is closed; the child's own line is not.
10. **Cards are tapped or carried, and both do the same.** The tray closes up as cards leave it, as on boards P03d and P04b. All the cards must fit the column at the start, so the card size is worked out once from the full set and never changes during the exercise: the six cards of «Γράψε με τις κάρτες» are drawn at 88% of the size on P04b *(for review)*.
11. **Until the keyboard has a screen, «Πλήκτρα» writes with cards**, and the settings page says so. A word with a letter that has no school drawing is also written with cards, since it cannot be written over.

### On the device

12. **The lesson package is built on the device** from the content that ships in the app, not at build time (corrects 0003). It is rebuilt when the parent changes a setting, which in this milestone happens on the same device. The same content always gives the same package id; a package carries no time of building.
13. **The child's place is kept for one walk**: the lesson row, the approved picture, the stage order and the way of writing. Changing the child's mark, the sound or the motion does not send them back to the start; changing the order or the way of writing does, because it is then a different walk.
14. **Storage is not trusted.** A stored package is validated again part by part, must still match its approval and its own id, and is otherwise treated as absent. A saved place must name a state the lesson has and carry progress of the right shape, or the lesson starts from the beginning.
15. **Offline is the service worker plus IndexedDB.** The whole app is one bundle kept on the device with its icons and the Greek and Latin parts of the two typefaces. A new version takes over the next time the app is opened and never reloads a page the child is on.
16. **The curriculum table is JSON for now**, with the columns and the validator of 0008. The CSV a teacher fills in and the checker that explains problems in Greek come in Milestone 2.

## Consequences

- The lesson machine has no delayed transitions, and a test fails if one is added. Every state can be saved and restored; a test closes and reopens the tablet after every single action of a whole lesson.
- A child who taps a crossed plank by accident is moved back a stage. Only crossed planks respond, the lesson object visibly moves there, and «Πάμε» brings them forward again with nothing lost. If this proves confusing in use, the alternative is a separate, smaller "one plank back" control.
- A parent who changes the stage order in the middle of a lesson restarts that lesson. Once lessons are sent from a phone to a tablet (Milestone 2), 0003 applies as written: settings reach the tablet with the next package and never mid-lesson.
- `vite-plugin-pwa` brings in Workbox's build tools (about 270 development packages, none shipped to the device). Accepted for a well-trodden way to version what is cached.
