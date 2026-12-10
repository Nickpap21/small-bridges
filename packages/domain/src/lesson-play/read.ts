import type { CurriculumLesson } from '../curriculum/lesson';

/**
 * Διαβάζω. The school book lies open on the table. First the app reads the
 * lesson's lines; then the child and a grown-up read them in turns.
 */
export const READ_STEPS = ['listen', 'together'] as const;
export type ReadStep = (typeof READ_STEPS)[number];

export type Reader = 'helper' | 'child';

export interface ReadLine {
  text: string;
  reader: Reader;
}

/** The lines in turns. The grown-up reads first, so the child hears a turn before taking one. */
export function readLines(lesson: CurriculumLesson): ReadLine[] {
  return lesson.readTogether.map((text, index) => ({ text, reader: index % 2 === 0 ? 'helper' : 'child' }));
}

export interface ReadState {
  /** The app has read the lines aloud, to the end, at least once. */
  heard: boolean;
  /** Which lines have been read in turns, in order. */
  lines: boolean[];
}

export function startReading(lesson: CurriculumLesson): ReadState {
  return { heard: false, lines: lesson.readTogether.map(() => false) };
}

/** The line whose turn it is, counted from 0; null when every line has been read. */
export function readTurn(state: ReadState): number | null {
  const turn = state.lines.indexOf(false);
  return turn === -1 ? null : turn;
}

export function pageHeard(state: ReadState): ReadState {
  return state.heard ? state : { ...state, heard: true };
}

/** A line is read when the readers say so, by touching it. Only the line whose turn it is can be. */
export function lineRead(state: ReadState, line: number): ReadState {
  return line === readTurn(state) ? { ...state, lines: state.lines.map((read, index) => read || index === line) } : state;
}

export function readStepDone(step: ReadStep, state: ReadState): boolean {
  // A lesson without lines has nothing to hear and nothing to take turns with.
  return step === 'listen' ? state.heard || state.lines.length === 0 : readTurn(state) === null;
}

export function readFinished(state: ReadState): boolean {
  return READ_STEPS.every((step) => readStepDone(step, state));
}
