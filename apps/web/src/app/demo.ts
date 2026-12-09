import { PALETTE, buildStageOrder, isPaletteColour, type NameForms, type TokenShape } from '@small-bridges/domain';
import demo from '@small-bridges/content/demo.json';
import { lessonObject } from '../scene/catalogue';

/**
 * Milestone 0 has no accounts and no stored lessons yet. Screens read this one
 * example child and lesson, so they can be built and tested against real
 * shapes of data. It is replaced by the family and lesson stores in the next
 * milestones.
 */
const tokenColour = isPaletteColour(demo.child.token.colour) ? PALETTE[demo.child.token.colour] : PALETTE.green;

export const demoChild = {
  name: demo.child.name satisfies NameForms,
  token: { shape: demo.child.token.shape as TokenShape, colour: tokenColour },
  stageOrder: buildStageOrder(),
};

const { article, word } = demo.lesson;

export const demoLesson = {
  ...demo.lesson,
  object: lessonObject(demo.lesson.object),
  /** The word with its article, as a sentence starts: «Το παπί». */
  objectName: `${article.charAt(0).toLocaleUpperCase('el')}${article.slice(1)} ${word}`,
};

export const demoNote = demo.note;
