import { isPaletteColour, type PaletteColour } from '../curriculum/palette';
import { SHAPE_LIMITS, clamp, isRecord, sanitizeShapes, type Shape } from '../curriculum/shapes';

/**
 * A scene is a picture described as data. Whatever its source (a person or an
 * AI model) it is untrusted until it has been through `sanitizeScene`, which
 * keeps only what it can prove is safe and drops the rest (ADR 0004).
 */

/** The picture frame of the design is 368×244; scenes use twice that. */
export const SCENE_CANVAS = { width: 736, height: 488 } as const;

export const SCENE_LIMITS = {
  ...SHAPE_LIMITS,
  maxObjects: 10,
  wordLength: 24,
  minObjectWidth: 120,
  maxObjectWidth: 300,
  defaultObjectWidth: 200,
} as const;

export interface SceneObject {
  /** A Greek word makes the object tappable; the app says and shows it. */
  word: string | null;
  shapes: Shape[];
}

export interface Placement {
  x: number;
  y: number;
  w: number;
}

export interface Scene {
  background: PaletteColour;
  objects: SceneObject[];
  /** Where the app draws the lesson object. A scene never contains its drawing. */
  lessonObject: Placement;
}

export type SceneResult = { ok: true; scene: Scene } | { ok: false; reason: 'not-an-object' | 'nothing-to-draw' };

export interface SceneOptions {
  /** The lesson's word. An object carrying it is removed: the app draws that one. */
  targetWord: string;
  /** Height divided by width of the lesson object. */
  objectAspect: number;
}

const GREEK_WORD = /^[\u0386\u0388-\u038A\u038C\u038E-\u03A1\u03A3-\u03CE]+$/;

function sanitizeWord(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const word = raw.normalize('NFC').trim();
  if (word.length === 0 || word.length > SCENE_LIMITS.wordLength) return null;
  const parts = word.split(' ');
  if (parts.length > 2 || !parts.every((part) => GREEK_WORD.test(part))) return null;
  return word;
}

/** The same word whatever the capitals: «Παπί» is «παπί». */
export function sameWord(a: string, b: string): boolean {
  return a.normalize('NFC').toLocaleLowerCase('el') === b.normalize('NFC').toLocaleLowerCase('el');
}

function sanitizePlacement(raw: unknown, aspect: number): Placement {
  const source = isRecord(raw) ? raw : {};
  const w = clamp(source.w, SCENE_LIMITS.minObjectWidth, SCENE_LIMITS.maxObjectWidth, SCENE_LIMITS.defaultObjectWidth);
  const h = w * aspect;
  const maxX = Math.max(0, SCENE_CANVAS.width - w);
  const maxY = Math.max(0, Math.floor((SCENE_CANVAS.height - h) * 10) / 10);
  return {
    x: clamp(source.x, 0, maxX, Math.round(maxX / 2)),
    y: clamp(source.y, 0, maxY, Math.round(maxY / 2)),
    w,
  };
}

export function sanitizeScene(input: unknown, options: SceneOptions): SceneResult {
  if (!isRecord(input)) return { ok: false, reason: 'not-an-object' };

  const objects: SceneObject[] = [];
  const rawObjects = Array.isArray(input.objects) ? input.objects.slice(0, SCENE_LIMITS.maxScanned) : [];
  for (const raw of rawObjects) {
    if (!isRecord(raw)) continue;
    const shapes = sanitizeShapes(raw.shapes, SCENE_CANVAS);
    if (shapes.length === 0) continue;
    const word = sanitizeWord(raw.word);
    if (word !== null && sameWord(word, options.targetWord)) continue;
    objects.push({ word, shapes });
    if (objects.length === SCENE_LIMITS.maxObjects) break;
  }
  if (objects.length === 0) return { ok: false, reason: 'nothing-to-draw' };

  const aspect = Number.isFinite(options.objectAspect) && options.objectAspect > 0 ? options.objectAspect : 1;
  return {
    ok: true,
    scene: {
      background: isPaletteColour(input.background) ? input.background : 'sky',
      objects,
      lessonObject: sanitizePlacement(input.lessonObject, aspect),
    },
  };
}
