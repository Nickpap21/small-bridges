import { isPaletteColour, type PaletteColour } from './palette';

/**
 * The drawing vocabulary shared by lesson objects and scenes: four simple
 * shapes in palette colours. Anything read from outside (a content file, an AI
 * model) goes through `sanitizeShapes`, which keeps only what it can prove is
 * safe and drops the rest (ADR 0004).
 */
export const SHAPE_LIMITS = {
  maxShapesPerObject: 12,
  /** How many raw entries are looked at before giving up, valid or not. */
  maxScanned: 48,
  pathLength: 700,
  maxStrokeWidth: 28,
  defaultStrokeWidth: 6,
  /** How far outside the canvas a shape may start, so hills can run off the edge. */
  overflow: 50,
} as const;

export type Shape =
  | { t: 'rect'; x: number; y: number; w: number; h: number; rx: number; fill: PaletteColour }
  | { t: 'circle'; cx: number; cy: number; r: number; fill: PaletteColour }
  | { t: 'ellipse'; cx: number; cy: number; rx: number; ry: number; fill: PaletteColour }
  | { t: 'path'; d: string; fill: PaletteColour | null; stroke: PaletteColour | null; sw: number };

export interface Bounds {
  width: number;
  height: number;
}

type Raw = Record<string, unknown>;

const PATH_DATA = /^[Mm][MmLlHhVvCcSsQqTtAaZz0-9\s,.-]*$/;

export function isRecord(value: unknown): value is Raw {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Reads a number, keeps it inside [min, max] and rounds it to one decimal. */
export function clamp(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n * 10) / 10));
}

function sanitizeShape(raw: unknown, canvas: Bounds): Shape | null {
  if (!isRecord(raw)) return null;
  const over = SHAPE_LIMITS.overflow;
  const x = (v: unknown, d: number) => clamp(v, -over, canvas.width + over, d);
  const y = (v: unknown, d: number) => clamp(v, -over, canvas.height + over, d);

  if (raw.t === 'path') {
    if (typeof raw.d !== 'string' || raw.d.length > SHAPE_LIMITS.pathLength || !PATH_DATA.test(raw.d)) return null;
    const fill = isPaletteColour(raw.fill) ? raw.fill : null;
    if (fill === null && raw.fill !== 'none' && raw.fill !== null && raw.fill !== undefined) return null;
    const stroke = isPaletteColour(raw.stroke) ? raw.stroke : null;
    if (fill === null && stroke === null) return null;
    const sw = stroke ? clamp(raw.sw, 1, SHAPE_LIMITS.maxStrokeWidth, SHAPE_LIMITS.defaultStrokeWidth) : 0;
    return { t: 'path', d: raw.d, fill, stroke, sw };
  }

  if (!isPaletteColour(raw.fill)) return null;
  const fill = raw.fill;
  switch (raw.t) {
    case 'rect':
      return {
        t: 'rect',
        x: x(raw.x, 0),
        y: y(raw.y, 0),
        w: clamp(raw.w, 1, canvas.width + 2 * over, 50),
        h: clamp(raw.h, 1, canvas.height + 2 * over, 50),
        rx: clamp(raw.rx, 0, 200, 0),
        fill,
      };
    case 'circle':
      return { t: 'circle', cx: x(raw.cx, canvas.width / 2), cy: y(raw.cy, canvas.height / 2), r: clamp(raw.r, 1, 450, 30), fill };
    case 'ellipse':
      return {
        t: 'ellipse',
        cx: x(raw.cx, canvas.width / 2),
        cy: y(raw.cy, canvas.height / 2),
        rx: clamp(raw.rx, 1, 600, 40),
        ry: clamp(raw.ry, 1, 450, 20),
        fill,
      };
    default:
      return null;
  }
}

/** Keeps the shapes that are valid, up to the limit. */
export function sanitizeShapes(raw: unknown, canvas: Bounds): Shape[] {
  if (!Array.isArray(raw)) return [];
  const shapes: Shape[] = [];
  for (const entry of raw.slice(0, SHAPE_LIMITS.maxScanned)) {
    const shape = sanitizeShape(entry, canvas);
    if (shape) shapes.push(shape);
    if (shapes.length === SHAPE_LIMITS.maxShapesPerObject) break;
  }
  return shapes;
}

/** Shapes thinner than this cannot be coloured in by a finger: an eye, a ripple, the stick of an umbrella. */
const THIN = 12;

/**
 * Whether a shape has an inside that can be coloured. Drawn lines and very
 * small or thin shapes do not; on a colouring page they stay solid ink.
 */
export function hasInside(shape: Shape): boolean {
  switch (shape.t) {
    case 'rect':
      return Math.min(shape.w, shape.h) >= THIN;
    case 'circle':
      return shape.r * 2 >= THIN;
    case 'ellipse':
      return Math.min(shape.rx, shape.ry) * 2 >= THIN;
    case 'path':
      return shape.fill !== null;
  }
}
