import type { CurriculumLesson } from '../curriculum/lesson';
import type { Utterance } from './speech';

/** Ακούω. The word taken apart: its letters, its syllables, and the whole word. */
export interface ListenPiece {
  id: string;
  kind: 'letter' | 'syllable' | 'word';
  text: string;
  /** Which syllable a letter or syllable belongs to; null for the word. */
  syllable: number | null;
}

export function listenPieces(lesson: CurriculumLesson): ListenPiece[] {
  const letters = lesson.letters.flatMap((group, syllable) =>
    group.map((text, index): ListenPiece => ({ id: `letter-${syllable}-${index}`, kind: 'letter', text, syllable })),
  );
  const syllables = lesson.syllables.map((text, syllable): ListenPiece => ({ id: `syllable-${syllable}`, kind: 'syllable', text, syllable }));
  return [...letters, ...syllables, { id: 'word', kind: 'word', text: lesson.word, syllable: null }];
}

export interface ListenState {
  /** The piece that is lit: the one heard most recently. */
  last: string | null;
  /** Which pieces have been heard at least once. Not how often. */
  heard: string[];
}

export const listenStart: ListenState = { last: null, heard: [] };

export function hear(state: ListenState, pieceId: string, lesson: CurriculumLesson): { state: ListenState; say: Utterance[] } {
  const piece = listenPieces(lesson).find((candidate) => candidate.id === pieceId);
  if (!piece) return { state, say: [] };
  const say: Utterance[] = [{ kind: piece.kind, text: piece.text }];
  if (state.last === pieceId) return { state, say };
  return { state: { last: pieceId, heard: state.heard.includes(pieceId) ? state.heard : [...state.heard, pieceId] }, say };
}

/** Finished when every syllable and the word have been heard. Letters are there to explore. */
export function listenFinished(state: ListenState, lesson: CurriculumLesson): boolean {
  return listenPieces(lesson)
    .filter((piece) => piece.kind !== 'letter')
    .every((piece) => state.heard.includes(piece.id));
}
