import type { CurriculumLesson } from '../curriculum/lesson';
import { colouringPots, type PaletteColour } from '../curriculum/palette';
import { hasInside } from '../curriculum/shapes';
import type { Scene } from '../lesson-preparation/scene';
import { shuffled } from './shuffle';
import type { Utterance } from './speech';

/**
 * Φτιάχνω. The child chooses what to make with the lesson's picture: colour
 * it, put it together, or sing its word. None of the three can go wrong.
 */
export const MAKE_ACTIVITIES = ['colouring', 'puzzle', 'song'] as const;
export type MakeActivity = (typeof MAKE_ACTIVITIES)[number];

// ---- Colouring ----

/** The paper behind everything, which can be coloured like any shape. */
export const BACKGROUND = 'background';

export interface ColouringState {
  /** The pot in hand. */
  pot: PaletteColour;
  /** The colour of each region that has one. */
  fills: Record<string, PaletteColour>;
}

export const colouringStart: ColouringState = { pot: colouringPots[0] as PaletteColour, fills: {} };

/**
 * What can be coloured: the background and every shape of the scene that has
 * an inside. The lesson object is not among them: it arrives in its own
 * colours, the same drawing as everywhere else.
 */
export function colouringRegions(scene: Scene): string[] {
  const shapes = scene.objects.flatMap((object, o) => object.shapes.flatMap((shape, s) => (hasInside(shape) ? [`${o}-${s}`] : [])));
  return [BACKGROUND, ...shapes];
}

export function pickPot(state: ColouringState, pot: PaletteColour): ColouringState {
  return colouringPots.includes(pot) && pot !== state.pot ? { ...state, pot } : state;
}

export function paint(state: ColouringState, region: string, scene: Scene): ColouringState {
  if (!colouringRegions(scene).includes(region) || state.fills[region] === state.pot) return state;
  return { ...state, fills: { ...state.fills, [region]: state.pot } };
}

/** «Σβήσε»: the page is white again. The pot stays in hand. */
export function clearColouring(state: ColouringState): ColouringState {
  return Object.keys(state.fills).length === 0 ? state : { ...state, fills: {} };
}

// ---- Puzzle ----

/** The picture is cut into this many pieces, numbered along the rows from the top left. */
export const PUZZLE_GRID = { columns: 3, rows: 2 } as const;
const PIECES = PUZZLE_GRID.columns * PUZZLE_GRID.rows;

export interface PuzzleState {
  /** Every piece, in the order it lies in the tray. */
  tray: number[];
  /** The pieces that are in their place. */
  placed: number[];
  /** Pieces that were carried to a wrong place and have settled back into the tray. */
  sunk: number[];
}

export function createPuzzle(seed: string): PuzzleState {
  return { tray: shuffled(Array.from({ length: PIECES }, (_, piece) => piece), `${seed}:puzzle`), placed: [], sunk: [] };
}

/** The pieces still lying in the tray, in tray order. */
export function trayPieces(state: PuzzleState): number[] {
  return state.tray.filter((piece) => !state.placed.includes(piece));
}

export function puzzleSolved(state: PuzzleState): boolean {
  return state.placed.length === PIECES;
}

/**
 * The child taps a piece (no `slot`: it goes to its own place) or carries it
 * to a place (`slot`). A piece carried to a place that is not its own lies
 * back in the tray; that is all. The last piece in says the word.
 */
export function placePiece(state: PuzzleState, piece: number, slot: number | undefined, lesson: CurriculumLesson): { state: PuzzleState; say: Utterance[] } {
  if (!trayPieces(state).includes(piece)) return { state, say: [] };
  if (slot !== undefined && slot !== piece) {
    if (state.sunk.includes(piece) || state.placed.includes(slot) || !state.tray.includes(slot)) return { state, say: [] };
    return { state: { ...state, sunk: [...state.sunk, piece] }, say: [] };
  }
  const placed: PuzzleState = { ...state, placed: [...state.placed, piece], sunk: state.sunk.filter((other) => other !== piece) };
  return { state: placed, say: puzzleSolved(placed) ? [{ kind: 'word', text: lesson.word }] : [] };
}

// ---- Song ----

/**
 * The chant of the lesson's word: each syllable three times, handing over to
 * the next one, and at the end the syllables in order and the whole word.
 * «πα πα πα πί · πί πί πί πα · πα πί παπί».
 */
export function songLines(lesson: CurriculumLesson): Utterance[][] {
  const syllable = (text: string): Utterance => ({ kind: 'syllable', text });
  const word: Utterance = { kind: 'word', text: lesson.word };
  const { syllables } = lesson;
  if (syllables.length < 2) return [[word, word, word], [word]];
  const rounds = syllables.map((text, index) => [text, text, text, syllables[(index + 1) % syllables.length] as string].map(syllable));
  return [...rounds, [...syllables.map(syllable), word]];
}

export interface SongState {
  /** The chant has been heard through to its end at least once. */
  heard: boolean;
}

// ---- The stage ----

export interface MakeState {
  /** What the child is making now; null while they are choosing. */
  choice: MakeActivity | null;
  colouring: ColouringState;
  puzzle: PuzzleState;
  song: SongState;
}

export function makeStart(lesson: CurriculumLesson): MakeState {
  return { choice: null, colouring: colouringStart, puzzle: createPuzzle(lesson.id), song: { heard: false } };
}

/** The child may walk on once they have made anything at all: some colour, the whole picture, or the song once through. */
export function makeFinished(make: MakeState): boolean {
  return Object.keys(make.colouring.fills).length > 0 || puzzleSolved(make.puzzle) || make.song.heard;
}
