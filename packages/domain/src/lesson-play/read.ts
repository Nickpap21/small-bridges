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
  /** Whose line it is, counted from 0. Equal to the number of lines when all have been read. */
  turn: number;
}

export const readStart: ReadState = { heard: false, turn: 0 };

export function pageHeard(state: ReadState): ReadState {
  return state.heard ? state : { ...state, heard: true };
}

/** A line is read when the readers say so, by touching it. Only the line whose turn it is can be. */
export function lineRead(state: ReadState, line: number, lesson: CurriculumLesson): ReadState {
  return line === state.turn && line < lesson.readTogether.length ? { ...state, turn: line + 1 } : state;
}

export function readStepDone(step: ReadStep, state: ReadState, lesson: CurriculumLesson): boolean {
  const lines = lesson.readTogether.length;
  // A lesson without lines has nothing to hear and nothing to take turns with.
  return step === 'listen' ? state.heard || lines === 0 : state.turn >= lines;
}

export function readFinished(state: ReadState, lesson: CurriculumLesson): boolean {
  return READ_STEPS.every((step) => readStepDone(step, state, lesson));
}
