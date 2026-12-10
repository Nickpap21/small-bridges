import { boxesTouch, shapesBounds, type Box } from '../curriculum/bounds';
import type { CurriculumLesson } from '../curriculum/lesson';
import type { LessonObject } from '../curriculum/lesson-object';
import { SCENE_CANVAS, type Placement, type Scene } from '../lesson-preparation/scene';
import type { Utterance } from './speech';

/**
 * Παίζω. The lesson object has hidden in its own picture and peeks out from
 * behind something. The child looks for it. Things with a word lift when
 * touched; nothing is a wrong answer and nothing is counted.
 */
export interface HidingPlace {
  placement: Placement;
  /** The scene object it is drawn just beneath; null when it has nowhere to hide and stays in front. */
  behind: number | null;
}

/** How much of the object shows above its hiding place. More than half, so it can always be found. */
const PEEK = 0.55;

/**
 * Works out where the object hides, from the scene alone, so that a scene
 * (written by a person or by an AI model) cannot hide it where it could not
 * be found. It goes behind the first thing that is wide and tall enough,
 * with the top of it showing, and only where nothing drawn later is in front
 * of the part that shows.
 */
export function hidingPlace(scene: Scene, object: LessonObject): HidingPlace {
  const w = scene.lessonObject.w;
  const h = w * object.aspect;
  const boxes = scene.objects.map((sceneObject) => shapesBounds(sceneObject.shapes));

  for (const [index, cover] of boxes.entries()) {
    const wideEnough = cover.right - cover.left >= w;
    const tallEnough = cover.bottom - cover.top >= h * (1 - PEEK);
    const y = Math.round((cover.top - h * PEEK) * 10) / 10;
    if (!wideEnough || !tallEnough || y < 0 || y + h > SCENE_CANVAS.height) continue;
    const middle = (cover.left + cover.right) / 2;
    const x = Math.round(Math.min(SCENE_CANVAS.width - w, Math.max(0, middle - w / 2)) * 10) / 10;
    const showing: Box = { left: x, top: y, right: x + w, bottom: cover.top };
    if (boxes.slice(index + 1).some((later) => boxesTouch(later, showing))) continue;
    return { placement: { x, y, w }, behind: index };
  }
  return { placement: scene.lessonObject, behind: null };
}

export interface PlayState {
  /** The thing that is lifted now, by its word. */
  lifted: string | null;
  found: boolean;
}

export const playStart: PlayState = { lifted: null, found: false };

/**
 * A touch on the picture. A thing with a word lifts and says its word;
 * touched again it settles back. The lesson object, once touched, is found.
 */
export function seek(state: PlayState, word: string, lesson: CurriculumLesson, things: readonly string[]): { state: PlayState; say: Utterance[] } {
  if (!things.includes(word)) return { state, say: [] };
  const say: Utterance[] = [{ kind: 'word', text: word }];
  if (word === lesson.word) return { state: state.found && state.lifted === null ? state : { lifted: null, found: true }, say };
  return { state: { ...state, lifted: state.lifted === word ? null : word }, say };
}
