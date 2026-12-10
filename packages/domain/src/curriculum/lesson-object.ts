import { isRecord, sanitizeShapes, type Shape } from './shapes';

/**
 * The thing a lesson's word names, drawn once by the app and used unchanged in
 * the picture, the exercises, the puzzle, the colouring page and the worksheet.
 */
export interface LessonObject {
  id: string;
  viewBox: { x: number; y: number; width: number; height: number };
  /** Height divided by width. */
  aspect: number;
  /** Plain English, for the prompt that asks an AI model to leave room for it. */
  description: string;
  shapes: Shape[];
}

export type LessonObjectResult = { ok: true; object: LessonObject } | { ok: false; reason: 'bad-id' | 'bad-view-box' | 'nothing-to-draw' };

const ID = /^[a-z][a-z0-9-]{0,31}$/;
const DESCRIPTION = /^[A-Za-z0-9 ,.'-]{0,120}$/;

export function sanitizeLessonObject(input: unknown): LessonObjectResult {
  const raw = isRecord(input) ? input : {};
  if (typeof raw.id !== 'string' || !ID.test(raw.id)) return { ok: false, reason: 'bad-id' };

  // Written by hand as [x, y, width, height]; stored in a package in the named form.
  const named = isRecord(raw.viewBox) ? [raw.viewBox.x, raw.viewBox.y, raw.viewBox.width, raw.viewBox.height] : [];
  const box: unknown[] = Array.isArray(raw.viewBox) ? raw.viewBox : named;
  const [x, y, width, height] = box;
  const numbers = [x, y, width, height].every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 1000);
  if (box.length !== 4 || !numbers || (width as number) <= 0 || (height as number) <= 0) {
    return { ok: false, reason: 'bad-view-box' };
  }
  const viewBox = { x: x as number, y: y as number, width: width as number, height: height as number };

  const shapes = sanitizeShapes(raw.shapes, viewBox);
  if (shapes.length === 0) return { ok: false, reason: 'nothing-to-draw' };

  return {
    ok: true,
    object: {
      id: raw.id,
      viewBox,
      aspect: viewBox.height / viewBox.width,
      description: typeof raw.description === 'string' && DESCRIPTION.test(raw.description) ? raw.description : '',
      shapes,
    },
  };
}
