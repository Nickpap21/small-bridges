# 0006 · The lesson flow is one state machine built from the child's stage order

**Status:** Accepted (2026-12-09) See [0011](0011-milestone-1a-moving-through-a-lesson.md) for the events as built and for walking back.

## Context

The lesson has eight stages in an order the parent sets per child, with Δείχνω always last. Some stages have steps inside them (Λύνω has three and a closing state; Φτιάχνω has a choice then an activity; Διαβάζω has two). The flow must be predictable, resumable after the tablet sleeps, and free of timers.

## Decision

A factory in `apps/web/src/lesson-play` builds one XState machine from a lesson package:

```
start → stage[order[0]] → … → stage[order[6]] → show → end
```

- Each stage is a child state with its own steps. What counts as a correct answer and when a stage is finished are pure functions in the domain; the machine only sequences them.
- Events come from the child only (`TAP`, `PLACE`, `CHOOSE`, `NEXT`, `BACK`, `REPEAT_INSTRUCTION`, `CLOSE`). There are no delayed transitions and no timeouts. Where the prototype used a timer to step through lines, the machine waits for the audio port's "finished" event or the child's next tap.
- The child can always go back one plank and forward from a finished one. Nothing is lost by going back.
- The machine's state is saved to the device after every transition and restored on reopening, so a lesson resumes exactly where it stopped.
- The context holds what the notebook needs and nothing else: stages crossed, the choice in Φτιάχνω, pages read, references to recordings. No counts of attempts, no durations.

Tests are written first: every stage order reaches `end`; `show` is always last; a wrong answer leaves the state unchanged apart from "say this word"; save and restore round-trips at every state.

## Consequences

- The bridge at the top of every screen is a direct view of machine state, so what the child sees and what the app does cannot drift apart.
- A new stage or a different game for stage 7 is a new child state; the rest is untouched.
- XState adds a dependency and a learning step. Accepted for a flow with this many states and a hard requirement to resume.
