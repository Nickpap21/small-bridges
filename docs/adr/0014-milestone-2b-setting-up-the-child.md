# 0014 · Setting up the child: the name's forms, the order of the steps, and writing with keys

**Status:** Accepted (2026-12-10). Items marked *for review* are choices the design does not draw; they stand until the owner says otherwise.

## Context

Board G07 has three rows that led nowhere: the name, the order of the steps, and the writing mode «Πλήκτρα», which fell back to cards. The design draws no page for the first two and no child board for the third (plan, question 14: derive them in direction Γ and show them for approval). None of the three needs a server, so they were built before accounts, as their own milestone.

## Decisions

### Scope

1. **Milestone 2b is the child's set-up; accounts, pairing, sending and PostgreSQL become 2c.** The plan's 2b held both. The first is three screens to look at and approve; the second is the first server work and deserves a pull request of its own.

### The name

2. **The app suggests the forms of the name and the guardian decides** (plan, question 15). Greek uses the name in three shapes: «ο Γιάννης», «Γεια σου, Γιάννη!», «του Γιάννη». The rules are in the domain: a boy's name in -ης, -ας, -ες, -ους drops its ς; one in -ος takes -ο or -ε by where the stress falls, and -ου; a girl's name that ends in a vowel takes ς for whose something is; anything else is left as typed.
3. **The suggestion is often right and sometimes wrong, and the page is built for that.** «Στέλιος» is suggested as «Στέλιε» where families say «Στέλιο»; no rule tells it from «Μάριε». So each form is shown in the sentence it is used in («Γεια σου, Γιάννη!», «Το μάθημα του Γιάννη»), can be corrected, and a corrected form is the one used. The rules need a teacher or a philologist to look at them *(for review)*.
4. **«ο» or «η» is guessed from the last letter and asked once.** The guardian's choice wins over the guess and is kept.
5. **A name is kept only when the guardian presses «Κράτησέ το».** Every other choice on «Το παιδί» is kept at once; a name half typed must not appear on the child's start board on a shared device.
6. **A name is cleaned like any text from a person**: letters, spaces, hyphens and apostrophes, at most forty characters. This was already the rule for stored names; the page uses the same function.

### The order of the steps

7. **Each step moves one place up or down; «Δείχνω» is shown last and has no buttons.** This is the prototype's behaviour. The rule that nothing moves «Δείχνω» or passes it stays in the domain, where it was.
8. **A change is kept at once, and a lesson that is open starts again from the beginning.** A saved place belongs to an order; walking a bridge whose planks have moved under the child would be the opposite of predictable. The page says so in one line.
9. **After a move the same button of the same step keeps the focus**, so a step can be moved several places by pressing again, with a finger, a keyboard or a switch.

### Writing with keys

10. **The board is derived from P04b** *(for review)*: the same places for the letters, and under them, in a tray, the letters of a Greek keyboard as small paper keys in their three usual rows. The prototype opens the device's own keyboard instead. That keyboard covers half the board, looks different on every tablet, may not be set to Greek, and brings suggestions and sounds of its own; none of that is calm or predictable.
11. **The real layout, not the alphabet** *(for review)*. A child who writes with keys is learning where the letters are; the rows are the ones a real Greek keyboard has, so what is learned here carries over.
12. **A real keyboard writes too, by where its keys are**, not by what the device types: the key where π is writes π even on a tablet set to English.
13. **The accent belongs to the word; the app writes it** *(for review, with a teacher)*. The key ι writes the ί of «παπί». Typing an accent takes two keys in a fixed order, which is a lesson of its own for later. Either sigma is taken for a sigma.
14. **A key that is not the next letter writes nothing. It lies low and pale until another key is pressed, and the app says that letter.** This is the wrong-answer rule of the boards, for keys. Nothing is counted and nothing is kept about wrong keys beyond the one lying low now. For now the saying is silent, as it is for the letter cards: a device voice says a letter's name and not its sound, so single letters wait for a recorded voice (Milestone 4).
15. **There is no «Σβήσε ένα γράμμα».** The prototype has it; here only the next letter can be written, so there is never a letter to take back.
16. **Keys show the school's letter shapes where they are drawn and the fallback typeface where they are not**, like every other lesson text. In the first unit this makes the letters the child has met a little heavier than the rest *(for review)*.

## Consequences

- G07 has no dead rows left except «Η φωνή σου» (Milestone 4).
- The three writing modes are three states of one stage in the lesson's progress; the flow gained one event (`KEY`).
- The grown-up in «Διαβάζουμε μαζί» is still «Η μαμά»; that label comes with accounts (2c).
