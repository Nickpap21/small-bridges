import type { CurriculumLesson } from '../curriculum/lesson';
import { shuffled } from './shuffle';
import type { Utterance } from './speech';

/** Λύνω, first step: which card says the lesson's word? */
export interface FindState {
  found: boolean;
  /** Wrong cards that have settled back into the tray. */
  sunk: string[];
}

export const findStart: FindState = { found: false, sunk: [] };

export function findChoices(lesson: CurriculumLesson): string[] {
  return shuffled([lesson.word, ...lesson.otherWords], `${lesson.id}:find`);
}

/**
 * Every card says its word when touched. A wrong one also sinks; that is the
 * whole consequence of a wrong answer.
 */
export function chooseWord(state: FindState, word: string, lesson: CurriculumLesson): { state: FindState; say: Utterance[] } {
  if (word !== lesson.word && !lesson.otherWords.includes(word)) return { state, say: [] };
  const say: Utterance[] = [{ kind: 'word', text: word }];
  if (state.found) return { state, say };
  if (word === lesson.word) return { state: { ...state, found: true }, say };
  if (state.sunk.includes(word)) return { state, say };
  return { state: { ...state, sunk: [...state.sunk, word] }, say };
}
