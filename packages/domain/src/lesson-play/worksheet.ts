import type { CurriculumLesson } from '../curriculum/lesson';
import { shuffled } from './shuffle';

/**
 * The paper version of a lesson (board «Φύλλο εργασίας»): the same word,
 * syllables and other words as on the screen, to do with a pencil. The
 * picture to colour is the lesson's approved picture, drawn by the same
 * code as on the tablet; it is not part of this.
 */
export interface Worksheet {
  word: string;
  /** The word in grey, to write over. */
  trace: string[];
  /** «πα + πί = ____» */
  syllables: string[];
  /** The words to find the lesson's word among. */
  choices: string[];
}

/** A word up to this long is given twice on the line to write over. */
const TWICE_UP_TO = 4;

export function worksheet(lesson: CurriculumLesson): Worksheet {
  const { word } = lesson;
  return {
    word,
    trace: [...word].length <= TWICE_UP_TO ? [word, word] : [word],
    syllables: [...lesson.syllables],
    choices: shuffled([word, ...lesson.otherWords], `${lesson.id}:sheet`),
  };
}
