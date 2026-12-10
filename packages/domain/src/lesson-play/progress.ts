import type { CurriculumLesson } from '../curriculum/lesson';
import { layoutWord } from '../curriculum/letters';
import type { Stage } from '../curriculum/stages';
import type { WritingMode } from '../family/child';
import { arrangementSolved, createArrangement, type Arrangement } from './arrange';
import { findStart, type FindState } from './find';
import { listenFinished, listenStart, type ListenState } from './listen';
import { seeFinished, seeStart, type SeeState } from './see';

/** Λύνω has three small steps, always in this order. */
export const SOLVE_STEPS = ['find', 'join', 'letters'] as const;
export type SolveStep = (typeof SOLVE_STEPS)[number];

export interface SolveState {
  find: FindState;
  join: Arrangement;
  letters: Arrangement;
}

export type WriteState = { mode: 'trace'; written: boolean[] } | { mode: 'cards'; cards: Arrangement };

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
}

export function startWriting(lesson: CurriculumLesson, mode: WritingMode): WriteState {
  const letters = lesson.letters.flat();
  // Writing over a word needs every one of its letters drawn; a word with a letter that is not drawn yet is written with cards.
  if (mode === 'trace' && layoutWord(lesson.word)) return { mode: 'trace', written: letters.map(() => false) };
  // The keyboard has no screen yet; until it does, the child writes with cards.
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
  };
}

export function solveStepSolved(step: SolveStep, solve: SolveState): boolean {
  if (step === 'find') return solve.find.found;
  return arrangementSolved(solve[step]);
}

export function writeFinished(write: WriteState): boolean {
  return write.mode === 'trace' ? write.written.every(Boolean) : arrangementSolved(write.cards);
}

/** The stages that have exercises so far. The others arrive in the next milestone and have nothing to finish yet. */
export const STAGES_WITH_EXERCISES: readonly Stage[] = ['see', 'listen', 'solve', 'write'];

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
    default:
      return true;
  }
}
