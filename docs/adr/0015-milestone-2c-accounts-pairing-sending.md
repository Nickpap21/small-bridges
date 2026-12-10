# 0015 · Accounts, pairing a tablet and sending a lesson: what Milestone 2c had to decide

**Status:** Accepted (2026-12-10), built in Milestone 2c. The items marked *for review* stay open until the owner says otherwise.

## Context

Until now everything was kept on one device. Sending a prepared lesson from a parent's phone to the child's tablet needs a server that knows which phone and which tablet belong together. That is the first personal data to leave a device, so this record is mostly about how little of it there is and who can reach it. ADR 0007 set the principles; this one makes them concrete and changes one detail of it (decision 7).

## Decisions

### Accounts

1. **An account is optional.** A family with one device can go on using the app with nothing kept anywhere else, exactly as in Milestone 2a. An account is asked for at the moment it is needed: to send a lesson to another device (and later for the teacher's notes, generated pictures and the parent's voice). Collecting the minimum starts with not collecting at all *(for review)*.
2. **A guardian signs in with an email address and a six-digit code sent to it** (plan, question 13). No password, no name, no phone number. The address is the only thing the server knows about the guardian.
3. **The sign-in is ours, about two hundred lines under test, not a library** *(for review)*. ADR 0002 leaned towards a maintained library. I looked at Better Auth 1.7 (the current stable; its email-code plugin fits). It would bring a user table with a name and a picture, session rows with an address and a browser name, and adapters and sign-in methods we do not use; its documentation could not be read from the build environment, so it would have been set up from its type files alone. What we need has no passwords to store and no tokens to sign: a random code, a random session token, both kept only as keyed hashes. The rules (how long a code lasts, how many tries, how often one may be asked for) are in the domain and tested there. If passkeys, sign-in through another service, or a second factor are ever wanted, that is the moment for the library.
4. **A code lasts ten minutes, can be tried five times, and opens the door once.** At most three codes are sent to one address in fifteen minutes. The answer to "send me a code" is the same whether or not the address has an account, so the form cannot be used to find out who uses the app.
5. **Codes, session tokens and device tokens are stored as keyed hashes** (HMAC-SHA-256 with a key the server holds outside the database). Six digits can be guessed from a plain hash in a second; with the key, a copy of the database alone opens nothing.
6. **A session is thirty days, in a cookie that scripts cannot read and that is sent only to this site** (`HttpOnly`, `Secure`, `SameSite=Lax`, the `__Host-` prefix). A request that changes something must be JSON and must come from the app's own pages; anything a browser marks as coming from another site is refused. Signing out deletes the session on the server.

### Pairing

7. **The tablet shows the code and the guardian types it** *(changes ADR 0007, which had the phone show it)*. Whoever types the code is then someone signed in, whose tries can be counted (five in ten minutes). The other way round, the code would be typed on a device that is nobody yet, and a lucky guess would hand a stranger a family's lessons. With this order the worst a guess can do is attach a stranger's tablet to the guesser's own family, and five tries in a million do not get there.
8. **A paired tablet holds a token of its own**, random, kept only as a keyed hash on the server, and revocable by the guardian. The child has no account. The server keeps nothing about the tablet itself: no model, no name it reports, no address.
9. **A family has one child for now.** The boards show one. More children is a change of the family's shape, not of the pairing.

### Sending

10. **The server seals the package, from the guardian's approved preparation, the child's settings and the curriculum it ships with.** It refuses a preparation that is not approved, by the same domain rule the device uses. A device builds a package only for itself («Άνοιξέ το σε αυτή τη συσκευή», as in Milestone 2a); it never builds what another device will run, and an approval is never taken from a client: the device asks the server to approve, as the signed-in guardian, the picture a guardian approved on it.
11. **The tablet trusts the server no more than it trusts its own storage.** What arrives is read by `readLessonPackage` like anything else: every part validated again, the approval checked against the picture, the id against the content. Then it is kept on the device, and the lesson runs offline as before.
12. **The tablet asks; the server does not push.** When the app is opened with a connection it asks once whether there is a newer lesson. No connection is kept open, no push service of a third party is involved, and a lesson in progress is never replaced under the child: a new one waits until the app is next opened at its start.

### Data

13. **PostgreSQL through Drizzle 0.45** (1.0 is still a release candidate; ADR 0002). Tables are created by migrations kept in the repository and applied when the API starts. Tests run the same migrations on PGlite, a PostgreSQL that runs inside the test process.
14. **What is stored**: the guardian's address; the child's settings (first name and its forms, mark, way of writing, order, sound, motion); what the child loves; preparations; the lesson that was sent; for each tablet a token hash. Nothing else. Free text is cleaned by the domain's functions on the way in and again on the way out.
15. **Mail goes through a port.** In development the code is written to the server's own output; in production it is sent by SMTP, which every mail service speaks, so naming the service (plan, question 13) is a matter of configuration. The message holds the code and nothing about the child.
16. **Export and deletion arrive with the data, not after it.** A guardian can download everything the family holds as one JSON file and can delete the family. Deleting removes every row and revokes every tablet; a tablet that is told it has been revoked clears what it holds.
17. **Logs hold ids and outcomes**, never addresses, names, codes or what the child loves.

### The device and the account

18. **The device keeps a copy of the family's work and the server holds the original.** What the guardian changes is written on the device first and sent to the server straight after, one thing after another in the order it was done. If it does not arrive, the device remembers that and sends everything again when there is a connection; the page says so in one sentence. What the server holds replaces the device's copy when the app opens, after anything unsent has gone up. Two phones changing the same thing while one of them has no connection: the last one to reach the server wins. That is acceptable for one family and one child, and it is the first thing to revisit if a second guardian is added *(for review)*.
19. **A family that holds nothing takes what is on the device it was made on; a family that holds something is not overwritten by a device that signs in.** The account page shows "signed in" only after this has finished, so a second device signing in a moment later sees the whole family and not half of it.
20. **With an account, a guardian of the family approves every picture.** The picture of the class lesson that ships with the app was checked by the team, which is what lets a device with no account start. It reaches the server unapproved, and the lesson list leads the guardian to the page where they see it and approve it *(for review)*.
21. **A device with no account and no pairing never calls the server.** A test watches every page for it. One that has either asks once when the app opens, waits at most two and a half seconds, and goes on with what it holds. A lesson that arrives later than that is kept and opens the next time; the child is never moved.
22. **A paired tablet takes the child's settings from the lesson it receives.** The package was sealed for the child as the family has them. Changing settings on the tablet itself lasts until the next lesson arrives.
23. **The tablet's token is kept in the device's own storage**, where the app's scripts can read it, because the tablet has to use it with no person present. It opens two things only: the lesson that was sent to this family, and a note of which lesson the tablet holds. The content policy allows no script from anywhere else. A guardian's session, which opens everything, stays in a cookie scripts cannot read.
24. **«Αυτή η συσκευή» is a page for a grown-up on the tablet**, reached from the front door: it shows the pairing code, asks for a newer lesson on request, and empties the device after one clear question. The design draws none of the four new pages (account, new tablet, this device, and the second button on G06 it does draw); they follow the pages of preparing a lesson *(for approval)*.

### Testing

25. **End-to-end tests run against the real API**, started beside the built app with a database inside its own process (PGlite) and mail kept in memory. One extra address, which exists only in that test server, lets a test read the code a guardian would find in their mail. A second device is a second browser with its own storage. In CI the Docker Compose job also signs a guardian in through nginx, PostgreSQL and real SMTP (a mail catcher in a container), then deletes the family.

## Consequences

- The app now has two places a guardian's work can live, the device and the server, behind one interface. This is the second real use that interface was waiting for.
- A family that signs in on a device that already holds work is asked nothing: if the family is new, what is on the device becomes the family's; if not, the family's work replaces it.
- The app's state on a device moved out of the React tree into one plain store, tested without a browser. The provider only reads it.
- Not built here: inviting a second guardian, more than one child, naming a tablet, and a notice on the phone when the tablet has finished a lesson (Milestone 5).
- The privacy notice, the lawful basis and the impact assessment still need a qualified person (ADR 0007). This milestone is the first that cannot go to real families without them.
