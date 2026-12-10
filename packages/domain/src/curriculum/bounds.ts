import type { Shape } from './shapes';

/**
 * The box a shape fits in. The promise is one-sided: a shape is never
 * outside its box. For curves the box may be a little larger than needed,
 * and for a path that cannot be read it is everything. Code that asks "is
 * this spot free?" can therefore trust a "yes".
 */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const EVERYTHING: Box = { left: -Infinity, top: -Infinity, right: Infinity, bottom: Infinity };
const NOTHING: Box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };

/** Rounds a box outwards to one decimal, with a hair to spare, so rounding never lets a shape out. */
function outwards(box: Box, spare: number): Box {
  const down = (n: number) => Math.floor((n - spare) * 10) / 10;
  const up = (n: number) => Math.ceil((n + spare) * 10) / 10;
  return { left: down(box.left), top: down(box.top), right: up(box.right), bottom: up(box.bottom) };
}

function grow(box: Box, x: number, y: number): Box {
  return { left: Math.min(box.left, x), top: Math.min(box.top, y), right: Math.max(box.right, x), bottom: Math.max(box.bottom, y) };
}

function join(a: Box, b: Box): Box {
  return { left: Math.min(a.left, b.left), top: Math.min(a.top, b.top), right: Math.max(a.right, b.right), bottom: Math.max(a.bottom, b.bottom) };
}

/** True when the two boxes share any room. Sharing only an edge does not count. */
export function boxesTouch(a: Box, b: Box): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

/** How many numbers each path command takes. */
const TAKES: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };

/**
 * Points along an elliptical arc, by the construction in the SVG standard
 * (endpoint to centre form). Close enough together that the curve between
 * two of them stays within a hair of the straight line.
 */
function arcPoints(x1: number, y1: number, rx: number, ry: number, turn: number, large: boolean, sweep: boolean, x2: number, y2: number): [number, number][] {
  rx = Math.abs(rx);
  ry = Math.abs(ry);
  if (rx === 0 || ry === 0 || (x1 === x2 && y1 === y2)) return [[x2, y2]];
  const phi = (turn * Math.PI) / 180;
  const cos = Math.cos(phi);
  const sin = Math.sin(phi);
  const dx = (x1 - x2) / 2;
  const dy = (y1 - y2) / 2;
  const px = cos * dx + sin * dy;
  const py = -sin * dx + cos * dy;
  // Radii too small to reach from one end to the other are scaled up, as the standard says.
  const reach = (px * px) / (rx * rx) + (py * py) / (ry * ry);
  if (reach > 1) {
    rx *= Math.sqrt(reach);
    ry *= Math.sqrt(reach);
  }
  const over = rx * rx * py * py + ry * ry * px * px;
  const factor = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - over) / over));
  const cxp = (factor * rx * py) / ry;
  const cyp = (-factor * ry * px) / rx;
  const cx = cos * cxp - sin * cyp + (x1 + x2) / 2;
  const cy = sin * cxp + cos * cyp + (y1 + y2) / 2;
  const start = Math.atan2((py - cyp) / ry, (px - cxp) / rx);
  let sweepAngle = Math.atan2((-py - cyp) / ry, (-px - cxp) / rx) - start;
  if (sweep && sweepAngle < 0) sweepAngle += 2 * Math.PI;
  if (!sweep && sweepAngle > 0) sweepAngle -= 2 * Math.PI;

  const steps = Math.max(2, Math.ceil(Math.abs(sweepAngle) / (Math.PI / 90)));
  const points: [number, number][] = [];
  for (let i = 1; i <= steps; i++) {
    const angle = start + (sweepAngle * i) / steps;
    const ex = rx * Math.cos(angle);
    const ey = ry * Math.sin(angle);
    points.push([cos * ex - sin * ey + cx, sin * ex + cos * ey + cy]);
  }
  return points;
}

function pathBounds(d: string): { box: Box; curved: boolean } {
  const tokens = d.match(/[A-Za-z]|-?\d*\.?\d+/g) ?? [];
  let box = NOTHING;
  let x = 0;
  let y = 0;
  let startX = 0;
  let startY = 0;
  /** The handle of the last curve, which the "smooth" commands mirror. */
  let handle: [number, number] | null = null;
  let curved = false;
  let i = 0;
  const unreadable = { box: EVERYTHING, curved: false };

  while (i < tokens.length) {
    const letter = tokens[i++] as string;
    const command = letter.toLowerCase();
    const takes = TAKES[command];
    if (takes === undefined) return unreadable;
    if (command === 'z') {
      x = startX;
      y = startY;
      handle = null;
      continue;
    }
    const relative = letter === command;
    let first = true;
    // A command letter may be followed by several sets of numbers.
    while (first || (i < tokens.length && !/[A-Za-z]/.test(tokens[i] as string))) {
      const raw = tokens.slice(i, i + takes);
      // The two flags of an arc may be written without a space after them; that form is not read here.
      if (raw.length < takes || raw.some((token) => /[A-Za-z]/.test(token)) || (command === 'a' && ![raw[3], raw[4]].every((flag) => flag === '0' || flag === '1'))) {
        return unreadable;
      }
      const n = raw.map(Number);
      i += takes;
      const at = (index: number, axis: 'x' | 'y') => (n[index] as number) + (relative ? (axis === 'x' ? x : y) : 0);
      let nextHandle: [number, number] | null = null;

      if (command === 'm' || command === 'l' || command === 't') {
        const toX = at(0, 'x');
        const toY = at(1, 'y');
        if (command === 't') {
          nextHandle = handle ? [2 * x - handle[0], 2 * y - handle[1]] : [x, y];
          box = grow(box, nextHandle[0], nextHandle[1]);
        }
        x = toX;
        y = toY;
        if (command === 'm' && first) {
          startX = x;
          startY = y;
        }
      } else if (command === 'h') {
        x = at(0, 'x');
      } else if (command === 'v') {
        y = at(0, 'y');
      } else if (command === 'c' || command === 's' || command === 'q') {
        const points = command === 'c' ? 3 : 2;
        if (command === 's') {
          const mirrored = handle ? [2 * x - handle[0], 2 * y - handle[1]] : [x, y];
          box = grow(box, mirrored[0] as number, mirrored[1] as number);
        }
        const fromX = x;
        const fromY = y;
        for (let p = 0; p < points; p++) {
          const px = (n[p * 2] as number) + (relative ? fromX : 0);
          const py = (n[p * 2 + 1] as number) + (relative ? fromY : 0);
          box = grow(box, px, py);
          if (p === points - 2) nextHandle = [px, py];
          x = px;
          y = py;
        }
      } else {
        const toX = at(5, 'x');
        const toY = at(6, 'y');
        curved = true;
        for (const [px, py] of arcPoints(x, y, n[0] as number, n[1] as number, n[2] as number, n[3] === 1, n[4] === 1, toX, toY)) box = grow(box, px, py);
        x = toX;
        y = toY;
      }
      box = grow(box, x, y);
      handle = nextHandle;
      first = false;
    }
  }
  return box.left === Infinity ? unreadable : { box, curved };
}

export function shapeBounds(shape: Shape): Box {
  switch (shape.t) {
    case 'rect':
      return { left: shape.x, top: shape.y, right: shape.x + shape.w, bottom: shape.y + shape.h };
    case 'circle':
      return { left: shape.cx - shape.r, top: shape.cy - shape.r, right: shape.cx + shape.r, bottom: shape.cy + shape.r };
    case 'ellipse':
      return { left: shape.cx - shape.rx, top: shape.cy - shape.ry, right: shape.cx + shape.rx, bottom: shape.cy + shape.ry };
    case 'path': {
      const { box, curved } = pathBounds(shape.d);
      // An arc is followed in small straight steps; the curve between two steps bulges out by less than this.
      return outwards(box, (shape.stroke ? shape.sw / 2 : 0) + (curved ? 0.2 : 0));
    }
  }
}

export function shapesBounds(shapes: readonly Shape[]): Box {
  return shapes.map(shapeBounds).reduce(join, NOTHING);
}
