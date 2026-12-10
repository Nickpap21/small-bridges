# Architecture decisions

One short record per significant decision. A record is never rewritten after it is accepted; a later record supersedes it.

Format: **Status** (Proposed · Accepted · Superseded by NNNN), **Context**, **Decision**, **Consequences**. "Proposed" means it depends on an open question in `docs/plan.md`.

| # | Decision | Status |
| --- | --- | --- |
| [0001](0001-modular-monolith.md) | Modular monolith with ports and adapters, three workspaces | Accepted |
| [0002](0002-stack-and-versions.md) | Stack, versions checked 2026-12-09, and four deviations | Accepted |
| [0003](0003-lesson-package.md) | A lesson reaches the tablet as one immutable package | Accepted |
| [0004](0004-scenes-as-data.md) | Pictures are validated data drawn by the app | Accepted |
| [0005](0005-lesson-generator-port.md) | AI behind one port; output is untrusted; approval is a domain rule | Accepted |
| [0006](0006-lesson-flow-machine.md) | The lesson flow is one state machine built from the child's stage order | Accepted |
| [0007](0007-childrens-data.md) | Children's data: minimum, EU, no third parties, export and deletion | Accepted, details Proposed |
| [0008](0008-curriculum-format.md) | Curriculum as a spreadsheet-shaped format with a validator | Proposed |
| [0009](0009-school-book.md) | The school book is referenced, never embedded | Accepted |
| [0010](0010-milestone-0-corrections.md) | What building Milestone 0 corrected in 0002 and 0004, and four small decisions | Accepted |
| [0011](0011-milestone-1a-moving-through-a-lesson.md) | How the child moves through a lesson: child-paced steps, walking back, speech, touch, what the device keeps (adjusts 0003 and 0006) | Accepted |
| [0012](0012-milestone-1b-making-reading-playing-showing.md) | Making, reading in turns with a recording that stays on the tablet, hide-and-seek, showing: how each starts, ends and stays calm | Accepted |
| [0013](0013-milestone-2a-three-lessons-and-preparing-one.md) | Three lessons as data; a preparation is a picture plus the guardian's approval; the guardian's and the child's side meet only at "open on this device"; longer words keep the layout | Accepted |
| [0014](0014-milestone-2b-setting-up-the-child.md) | The app suggests the forms of the child's name and the guardian decides; steps move one place at a time; writing with keys on the app's own Greek keyboard | Accepted |
| [0015](0015-milestone-2c-accounts-pairing-sending.md) | An optional account by mailed code, our own and small; the tablet shows the pairing code and the guardian types it (changes 0007); the server seals what is sent; what is stored, export and deletion | Accepted |
| [0016](0016-pictures-from-a-model.md) | Pictures from a model: the port answers with a reason (refines 0005); one adapter, four providers; a picture is taken whole or not at all; a daily allowance; the family's own key encrypted and never shown; what a guardian is told is sent | Accepted |
| [0017](0017-the-guardians-voice.md) | The guardian's voice: a clip belongs to a sound; the package names its clips and the sounds lie beside it (adjusts 0003); sounds encrypted in an S3-compatible store, Garage in Compose (settles 0002, deviation 4); clips sent one by one; the worksheet is one A4 page drawn by the same code | Accepted |
