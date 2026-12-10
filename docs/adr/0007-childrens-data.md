# 0007 · Children's data: minimum, EU, no third parties, export and deletion

**Status:** Principles Accepted (2026-12-09). Retention periods, hosting provider and recording sync are Proposed (plan, questions 3, 11, 12, 13).

## Context

The users include six-year-old autistic children. The data is about a child's schooling and, by implication, about a disability, and includes voice recordings. The brief requires minimum collection, EU hosting, no third-party trackers, export and deletion. In Greece a parent must consent for a child of this age.

## Decision

**What is stored, in full.**

| Data | Where | Why |
| --- | --- | --- |
| Guardian: email | Server | Sign-in and recovery. |
| Child: first name and its grammatical forms, token, writing mode, stage order, sound and motion levels | Server and tablet | To run the lesson as this child needs it. |
| Interests (the parent's words), drafts, approvals | Server | To prepare lessons. |
| Guardian's voice clips | Server (object storage) and tablet | The child hears a familiar voice. |
| Run summary: stages crossed, choice made, pages read | Tablet, then server | The notebook entry. |
| Recordings made in a lesson | Tablet; server only if the family's notebook needs them | Proposed: 30-day automatic deletion on the server. |
| Notebook notes, teacher's email and name | Server | Home–school communication. |

Not stored: surname, date of birth, diagnosis, school name, photos of the child, location, device identifiers beyond a random pairing id, attempt-level answers, timings.

**Rules.**

- The child has no account. A tablet is paired by a short code shown on the parent's phone and holds a revocable device token. *(Changed by ADR 0015, decision 7: the tablet shows the code and the signed-in guardian types it.)*
- All personal data is hosted in the EU. Backups too.
- The running app makes no request to any third-party origin: fonts and all assets are self-hosted, there is no analytics, no error reporting to an outside service, no CDN scripts. An end-to-end test fails on any cross-origin request.
- Operational logs contain ids, never names, notes or interest text.
- AI providers receive the lesson word and the interest text only (ADR 0005).
- A teacher sees only what a guardian shares into the notebook, and a guardian can remove the teacher at any time.
- **Export:** a guardian can download everything the family holds as one archive (JSON plus audio files).
- **Deletion:** a guardian can delete the child's profile or the whole family. Deletion removes database rows and stored files, revokes devices, and tells a paired tablet to clear its local data at next contact; local data can also be cleared on the tablet itself.
- Secrets (a family's own AI key) are encrypted at rest with a server-held key and never returned to a client.

## Consequences

- No product analytics. What we learn about use comes from talking to families and teachers.
- Diagnosing problems on a family's device is harder without remote error reporting. A guardian can choose to send a diagnostic report by hand; it contains no child data.
- The privacy notice, lawful basis and impact assessment need a qualified person. This record is the technical input to that work, not a substitute for it.
