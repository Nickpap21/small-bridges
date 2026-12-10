import { sanitizeLessonObject, sanitizeScene, type LessonObject, type Scene } from '@small-bridges/domain';
import duck from '@small-bridges/content/objects/duck.json';
import papiWeather from '@small-bridges/content/drafts/papi-weather.json';

/**
 * Content is read through the same validators as anything else that is drawn.
 * A file that fails stops the app at start-up instead of drawing something
 * unchecked; the content tests make sure that never ships.
 */
function loadObject(raw: unknown): LessonObject {
  const result = sanitizeLessonObject(raw);
  if (!result.ok) throw new Error(`Lesson object rejected: ${result.reason}`);
  return result.object;
}

const objects: Record<string, LessonObject> = { duck: loadObject(duck) };

export function lessonObject(id: string): LessonObject {
  const object = objects[id];
  if (!object) throw new Error(`No lesson object "${id}" in the catalogue`);
  return object;
}

export interface Picture {
  scene: Scene;
  object: LessonObject;
  sentence: string;
  description: string;
}

function loadPicture(raw: { object: string; word: string; sentence: string; description: string; scene: unknown }): Picture {
  const object = lessonObject(raw.object);
  const result = sanitizeScene(raw.scene, { targetWord: raw.word, objectAspect: object.aspect });
  if (!result.ok) throw new Error(`Scene rejected: ${result.reason}`);
  return { scene: result.scene, object, sentence: raw.sentence, description: raw.description };
}

/** The one hand-authored picture of Milestone 0. */
export const papiWeatherPicture = loadPicture(papiWeather);
