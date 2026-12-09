# 0004 · Pictures are validated data drawn by the app

**Status:** Accepted (2026-12-09). The canvas size is corrected in [0010](0010-milestone-0-corrections.md).

## Context

The lesson's object must look identical in the picture, the exercises, the puzzle, the colouring page and the worksheet, and AI must never draw it. AI output must be treated as untrusted. The approved look is paper craft: flat cut shapes in a fixed palette with soft shadows. The prototype already describes scenes as a list of simple shapes and checks every value before building SVG; that approach worked and is kept.

## Decision

A **scene** is data on an 800×450 canvas:

- a background colour;
- up to 10 objects, back to front, each with up to 12 shapes (`rect`, `circle`, `ellipse`, `path`) and an optional Greek word that makes it tappable;
- the placement of the lesson object: position and width only.

One validator in the domain accepts or rejects a scene. It checks types, clamps coordinates and sizes to the canvas, limits counts and string lengths, and accepts path data only if it matches a strict grammar of drawing commands and numbers. Anything else is dropped, and a scene with nothing usable is rejected.

Two changes from the prototype:

1. **Colours are palette names, not free hex values.** A scene may use only the paper palette of direction Γ (about a dozen named colours). This keeps every picture in the approved look, gives the colouring page its six pots for free, and removes a class of bad output.
2. **The lesson object comes from a catalogue** (`content/objects/`), one entry per object with its shapes in the same format. The renderer places it; a scene cannot contain a drawing for the target word.

One renderer turns a scene into SVG in four modes from the same data: picture (paper shadows, tappable rings), outline (colouring page and worksheet), pieces (puzzle), stage (Δείχνω, with curtains and caption). Hand-authored scenes are stored in the same format and pass the same validator.

## Consequences

- "Identical everywhere" holds by construction and is checked by a test comparing the object's path data across modes.
- Nothing from a generator is ever inserted as markup. The renderer builds elements from validated numbers and palette names.
- The palette limits what AI can depict. Accepted; it is the point.
- The hide-and-seek game can compute hiding places from the bounding boxes of tappable objects, so it works on any valid scene.
