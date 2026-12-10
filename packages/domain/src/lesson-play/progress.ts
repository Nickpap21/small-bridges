import type { CurriculumLesson } from '../curriculum/lesson';
import { layoutWord } from '../curriculum/letters';
import type { Stage } from '../curriculum/stages';
import type { WritingMode } from '../family/child';
import { arrangementSolved, createArrangement, type Arrangement } from './arrange';
import { findStart, type FindState } from './find';
import { playStart, type PlayState } from './hide';
import { listenFinished, listenStart, type ListenState } from './listen';
import { makeFinished, makeStart, type MakeState } from './make';
import { readFinished, startReading, type ReadState } from './read';
import { seeFinished, seeStart, type SeeState } from './see';
import { startTyping, typingFinished, type Typing } from './typing';

/** Λύνω has three small steps, always in this order. */
export const SOLVE_STEPS = ['find', 'join', 'letters'] as const;
export type SolveStep = (typeof SOLVE_STEPS)[number];

export interface SolveState {
  find: FindState;
  join: Arrangement;
  letters: Arrangement;
}

export type WriteState = { mode: 'trace'; written: boolean[] } | { mode: 'cards'; cards: Arrangement } | { mode: 'keyboard'; keys: Typing };

/**
 * Where the child is inside each stage. It holds what is on the table (which
 * card is where, what has been heard) and nothing about how they got there:
 * no counts, no times, no record of wrong tries.
 */
export interface Progress {
  see: SeeState;
  listen: ListenState;
  solve: SolveState;
  write: WriteState;
  make: MakeState;
  read: ReadState;
  play: PlayState;
}

export function startWriting(lesson: CurriculumLesson, mode: WritingMode): WriteState {
  const letters = lesson.letters.flat();
  // Writing over a word needs every one of its letters drawn; a word with a letter that is not drawn yet is written with cards.
  if (mode === 'trace' && layoutWord(lesson.word)) return { mode: 'trace', written: letters.map(() => false) };
  if (mode === 'keyboard') return { mode: 'keyboard', keys: startTyping(letters) };
  return { mode: 'cards', cards: createArrangement('letter', letters, lesson.extraLetters, `${lesson.id}:write`) };
}

export function startProgress(lesson: CurriculumLesson, mode: WritingMode): Progress {
  return {
    see: seeStart,
    listen: listenStart,
    solve: {
      find: findStart,
      join: createArrangement('syllable', lesson.syllables, [lesson.extraSyllable], `${lesson.id}:join`),
      letters: createArrangement('letter', lesson.letters.flat(), lesson.extraLetters.slice(0, 1), `${lesson.id}:letters`),
    },
    write: startWriting(lesson, mode),
    make: makeStart(lesson),
    read: startReading(lesson),
    play: playStart,
  };
}

export function solveStepSolved(step: SolveStep, solve: SolveState): boolean {
  if (step === 'find') return solve.find.found;
  return arrangementSolved(solve[step]);
}

export function writeFinished(write: WriteState): boolean {
  if (write.mode === 'trace') return write.written.every(Boolean);
  return write.mode === 'cards' ? arrangementSolved(write.cards) : typingFinished(write.keys);
}

/** Whether the child may walk on to the next plank. */
export function stageFinished(stage: Stage, progress: Progress, lesson: CurriculumLesson): boolean {
  switch (stage) {
    case 'see':
      return seeFinished(progress.see, lesson);
    case 'listen':
      return listenFinished(progress.listen, lesson);
    case 'solve':
      return SOLVE_STEPS.every((step) => solveStepSolved(step, progress.solve));
    case 'write':
      return writeFinished(progress.write);
    case 'make':
      return makeFinished(progress.make);
    case 'read':
      return readFinished(progress.read);
    case 'play':
      return progress.play.found;
    case 'show':
      // Showing the picture to someone happens away from the tablet; the child says when it is done.
      return true;
  }
}
