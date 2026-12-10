# 0012 · Making, reading together, hide-and-seek and showing: what Milestone 1b had to decide

**Status:** Accepted (2026-12-10). Items marked *for review* are choices the design does not draw; they stand until the owner says otherwise.

## Context

Boards P05a to P08 draw one moment of each activity of the second half of a lesson. They do not say how an activity starts, what finishes it, how the child gets from one thing to make to another, how a chant with no music is paced, who touches what when two people read in turns, or where the lesson object hides. The prototype's answers leaned on timers and on a fixed scene. Building «παπί» to its end settled the following.

## Decisions

### Φτιάχνω

1. **Making anything at all finishes the stage.** Some colour on the page, the whole puzzle, or the chant heard once through. «Πάμε» then appears on the activity and on the three choices. Looking at an activity and leaving it makes nothing.
2. **«Κάτι άλλο» goes back to the three choices** *(for review)*. The design draws no way from one activity to another. What was made stays as it was: a half-coloured page is still half-coloured when the child returns.
3. **On the colouring page the lesson object is already in its own colours** and cannot be coloured, as on P05b. Touching it says its word. This keeps it the same drawing as everywhere else.
4. **What can be coloured is every shape with an inside, and the paper behind them.** Thin and small shapes (the stick of the umbrella, the ripples, the rain) are ink, as drawn. No colour is right or wrong and colouring says nothing. «Σβήσε» gives a white page and keeps the pot in hand.
5. **The puzzle has six pieces, shown in the tray at three quarters of their size** *(for review)*. P05c shows three pieces left; all six at full size do not fit beside the picture. A tapped piece goes to its own place, so no child is stuck on carrying. A piece carried to another place lies back in the tray, flat and pale, and nothing is said. The last piece shows the picture whole and says the word.
6. **The song is a chant in the app's voice**: each syllable three times, handing over to the next, then the syllables and the word («πα πα πα πί · πί πί πί πα · πα πί παπί»). It has no tune and no instruments. It plays only when the child presses play, lights the card being said, waits a short breath (180 ms) after each one, and stops at the end. Pause holds it on its card; «Από την αρχή» starts it over; «Άκου ξανά» pauses it.
7. **With the sound off the chant still moves**, about one card a second, so the board works as something to read along with. The same holds for «Άκου τη σελίδα».

The pause between two cards is the one place where the app waits on a clock. It is the pace of something the child started and can stop, not a limit on the child, and it lives in the screen, not in the lesson machine, which still has no delayed transitions.

### Διαβάζω

8. **The book board shows where the page is, not the page**: the book's title and the page numbers on a drawn open book, and the voice says «Άνοιξε το βιβλίο σου στη σελίδα 10». This is version one of ADR 0009. The family's photograph of the page comes with the parent's side and stays behind its flag.
9. **«Άκου τη σελίδα» reads the lesson's lines, which we wrote** (question 8 of the plan), as often as asked. Hearing them once to the end opens the way to reading in turns.
10. **In turns, the grown-up reads first**, so the child hears a turn before taking one. The line whose turn it is lies large; **whoever read it touches it and the turn passes** *(for review)*. The app does not listen to the reading and nothing judges it. Arriving on the board the app says only «Διαβάζουμε μαζί.»; asked again it also reads the current line.
11. **The grown-up is «Η μαμά» for now**, as drawn on P06b *(for review)*. Who reads with the child becomes a setting with the family's accounts (Milestone 2).
12. **Recording is offered, never started by the app.** The microphone is open only between a press of the microphone button and the press that stops it; walking on closes it. The browser asks for permission the first time. A refusal is said in one plain line and the reading goes on without it.
13. **A recording stays on the tablet**: one per lesson, a new one replacing the old, deleted by the app thirty days after it was made, and deletable by the parent at any time from «Το παιδί». It is not uploaded, not analysed, and not part of the child's place in the lesson. A recording is never longer than three minutes; that is a guard against a tablet left recording on a table, not something the child is shown.

### Παίζω

14. **The app works out where the lesson object hides**, from the picture's own shapes: behind the first thing that is wide and tall enough, with more than half of it showing, and only where nothing drawn later covers the part that shows. If the picture has no such place, the object stays where it was. A picture, whether a person wrote it or an AI model proposed it, therefore cannot hide the object where it could not be found.
15. **Looking is never wrong.** A thing with a word lifts when touched and says its word, and settles when touched again. Touching the lesson object finds it: its word is said and shown, it comes out in front, and «Πάμε» appears. While it hides it has no ring, but a keyboard and a screen reader can still reach it.

### Δείχνω

16. **«Το λέω δυνατά» has the app say the caption**, as in the prototype, for a child who wants to show without speaking. **«Το έδειξα» ends the lesson.** Nothing checks what was shown or to whom, and nothing is recorded here.

### Data

17. **The lesson row has a new optional column, `genitive`** («του παπιού»), for sentences about the word such as the song's title. Greek cannot be declined reliably by rule, so a person writes it; without it the title is «Το τραγούδι.».
18. **The child's name carries its article** («ο»/«η»), suggested from the name's ending and correctable, for «Παρουσιάζει ο Γιάννης».
19. **The lesson package carries the book's title**, so the book board can name the book offline. It is part of the package's content hash.

## Consequences

- The eight stages of «παπί» can be played end to end on a tablet with no connection, and a test does exactly that.
- A child's place now includes what they made (the colours, the placed pieces, that the chant was heard), which lines were read, and whether the object was found. It still holds no counts, times or wrong tries, and a test checks the saved data for that.
- The tablet now holds a recording of a child's voice. It is the most sensitive thing the app keeps. Until Milestone 2 nothing can leave the device at all; before recordings are synchronised (question 11 of the plan), ADR 0007's rules for them need the owner's decisions on retention and on who may listen.
- A scene with no good hiding place gives a game that is over at the first touch. The curriculum checker of Milestone 2 should warn about such scenes, and the scene validator may later require one.
- Touch-to-pass-the-turn means a child can tap through the lines without reading. That is accepted: the grown-up is there, and the alternative is the app judging speech.
