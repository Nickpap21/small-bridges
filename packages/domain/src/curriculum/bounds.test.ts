import { describe, expect, it } from 'vitest';
import { boxesTouch, shapeBounds, shapesBounds } from './bounds';
import type { Shape } from './shapes';

const path = (d: string, sw = 0): Shape => ({ t: 'path', d, fill: sw ? null : 'paper', stroke: sw ? 'blue' : null, sw });

describe('the box around a shape', () => {
  it('is exact for the simple shapes', () => {
    expect(shapeBounds({ t: 'rect', x: 10, y: 20, w: 30, h: 40, rx: 4, fill: 'ink' })).toEqual({ left: 10, top: 20, right: 40, bottom: 60 });
    expect(shapeBounds({ t: 'circle', cx: 100, cy: 80, r: 30, fill: 'ink' })).toEqual({ left: 70, top: 50, right: 130, bottom: 110 });
    expect(shapeBounds({ t: 'ellipse', cx: 100, cy: 80, rx: 40, ry: 10, fill: 'ink' })).toEqual({ left: 60, top: 70, right: 140, bottom: 90 });
  });

  it('follows straight lines, absolute and relative', () => {
    expect(shapeBounds(path('M10 10L50 10V40H10Z'))).toEqual({ left: 10, top: 10, right: 50, bottom: 40 });
    expect(shapeBounds(path('M10 10l40 0v30h-40z'))).toEqual({ left: 10, top: 10, right: 50, bottom: 40 });
  });

  it('follows an arc along the curve, not only between its ends', () => {
    // The umbrella: a half circle of radius 100 standing on the line y = 264.
    const box = shapeBounds(path('M300 264a100 100 0 0 1 200 0z'));
    expect(box.left).toBeCloseTo(300, 0);
    expect(box.right).toBeCloseTo(500, 0);
    expect(box.top).toBeCloseTo(164, 0);
    expect(box.bottom).toBeCloseTo(264, 0);
  });

  it('takes the other side of the circle when the arc is drawn the other way', () => {
    const box = shapeBounds(path('M300 264a100 100 0 0 0 200 0z'));
    expect(box.top).toBeCloseTo(264, 0);
    expect(box.bottom).toBeCloseTo(364, 0);
  });

  it('holds the cloud of the first lesson', () => {
    const box = shapeBounds(path('M500 152H668a40 40 0 0 0 8-78a60 60 0 0 0-112-20a48 48 0 0 0-64 98z'));
    expect(box.top).toBeGreaterThan(0);
    expect(box.top).toBeLessThan(60);
    expect(box.bottom).toBeCloseTo(152, 0);
    expect(box.left).toBeGreaterThan(440);
    expect(box.left).toBeLessThan(500);
    expect(box.right).toBeGreaterThan(676);
    expect(box.right).toBeLessThan(720);
  });

  it('never lets a curve out of its box', () => {
    // The box of a curve holds its handles, which is more than the curve needs and never less.
    expect(shapeBounds(path('M0 100C0 0 100 0 100 100'))).toEqual({ left: 0, top: 0, right: 100, bottom: 100 });
    expect(shapeBounds(path('M0 100Q50 0 100 100T200 100'))).toEqual({ left: 0, top: 0, right: 200, bottom: 200 });
  });

  it('adds half the pen width around a drawn line', () => {
    expect(shapeBounds(path('M100 100L200 100', 12))).toEqual({ left: 94, top: 94, right: 206, bottom: 106 });
  });

  it('gives up safely on a path it cannot read: the box is everything', () => {
    const everything = shapeBounds(path('M10 10a5 5 0 115 5'));
    expect(everything.left).toBe(-Infinity);
    expect(everything.bottom).toBe(Infinity);
    expect(shapeBounds(path('M10 10L5'))).toEqual(everything);
  });

  it('joins the boxes of several shapes', () => {
    const shapes: Shape[] = [
      { t: 'rect', x: 396, y: 260, w: 8, h: 84, rx: 4, fill: 'ink' },
      { t: 'circle', cx: 400, cy: 200, r: 50, fill: 'terracotta' },
    ];
    expect(shapesBounds(shapes)).toEqual({ left: 350, top: 150, right: 450, bottom: 344 });
  });
});

describe('two boxes', () => {
  const box = { left: 0, top: 0, right: 10, bottom: 10 };
  it('touch when they share any room', () => {
    expect(boxesTouch(box, { left: 5, top: 5, right: 20, bottom: 20 })).toBe(true);
    expect(boxesTouch(box, { left: -Infinity, top: -Infinity, right: Infinity, bottom: Infinity })).toBe(true);
  });
  it('do not touch when they are apart or only share an edge', () => {
    expect(boxesTouch(box, { left: 11, top: 0, right: 20, bottom: 10 })).toBe(false);
    expect(boxesTouch(box, { left: 10, top: 0, right: 20, bottom: 10 })).toBe(false);
  });
});
