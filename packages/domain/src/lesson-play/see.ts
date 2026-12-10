import type { CurriculumLesson } from '../curriculum/lesson';
import type { Utterance } from './speech';

/** Βλέπω. The child touches things in the picture and hears their words. */
export interface SeeState {
  /** The thing touched most recently; its word is shown on the card. */
  last: string | null;
  /** Which things have been touched at least once. Not how often. */
  touched: string[];
}

export const seeStart: SeeState = { last: null, touched: [] };

/** `things` are the words that can be touched: the scene's named objects and the lesson object. */
export function touchPicture(state: SeeState, word: string, things: readonly string[]): { state: SeeState; say: Utterance[] } {
  if (!things.includes(word)) return { state, say: [] };
  const say: Utterance[] = [{ kind: 'word', text: word }];
  if (state.last === word) return { state, say };
  return { state: { last: word, touched: state.touched.includes(word) ? state.touched : [...state.touched, word] }, say };
}

/** The stage is finished once the child has met the lesson's own object. */
export function seeFinished(state: SeeState, lesson: CurriculumLesson): boolean {
  return state.touched.includes(lesson.word);
}
