import { describe, expect, it } from 'vitest';
import { sanitizeShapes } from '../curriculum/shapes';
import { SCENE_CANVAS, SCENE_LIMITS, sanitizeScene } from './scene';

const base = {
  background: 'sky',
  objects: [
    { shapes: [{ t: 'circle', cx: 140, cy: 524, r: 300, fill: 'sage' }] },
    {
      word: 'ομπρέλα',
      shapes: [
        { t: 'rect', x: 396, y: 260, w: 8, h: 84, rx: 4, fill: 'ink' },
        { t: 'path', d: 'M300 264a100 100 0 0 1 200 0z', fill: 'terracotta' },
      ],
    },
  ],
  lessonObject: { x: 310, y: 266, w: 223 },
};
const opts = { targetWord: 'παπί', objectAspect: 100 / 136 };

function ok(input: unknown) {
  const result = sanitizeScene(input, opts);
  if (!result.ok) throw new Error(`expected a scene, got: ${result.reason}`);
  return result.scene;
}

describe('sanitizeScene', () => {
  it('accepts a well-formed scene unchanged', () => {
    expect(ok(base)).toEqual({
      background: 'sky',
      objects: [
        { word: null, shapes: [{ t: 'circle', cx: 140, cy: 524, r: 300, fill: 'sage' }] },
        {
          word: 'ομπρέλα',
          shapes: [
            { t: 'rect', x: 396, y: 260, w: 8, h: 84, rx: 4, fill: 'ink' },
            { t: 'path', d: 'M300 264a100 100 0 0 1 200 0z', fill: 'terracotta', stroke: null, sw: 0 },
          ],
        },
      ],
      lessonObject: { x: 310, y: 266, w: 223 },
    });
  });

  it('rejects anything that is not an object with usable shapes', () => {
    for (const bad of [null, 'scene', 42, [], {}, { objects: 'x' }, { objects: [] }, { objects: [{ shapes: [] }] }]) {
      expect(sanitizeScene(bad, opts).ok).toBe(false);
    }
  });

  it('falls back to the default background when the colour is not in the palette', () => {
    expect(ok({ ...base, background: '#ff00ff' }).background).toBe('sky');
    expect(ok({ ...base, background: 'url(javascript:alert(1))' }).background).toBe('sky');
  });

  it('drops shapes whose fill is not a palette colour', () => {
    const scene = ok({
      ...base,
      objects: [{ shapes: [{ t: 'circle', cx: 1, cy: 1, r: 5, fill: '#123456' }, { t: 'circle', cx: 1, cy: 1, r: 5, fill: 'blue' }] }],
    });
    expect(scene.objects[0]?.shapes).toHaveLength(1);
  });

  it('clamps numbers to the canvas and rounds them to one decimal', () => {
    const scene = ok({
      ...base,
      objects: [{ shapes: [{ t: 'rect', x: -9999, y: 12.3456, w: 1e9, h: 'NaN', rx: -3, fill: 'blue' }] }],
    });
    const rect = scene.objects[0]?.shapes[0];
    expect(rect).toEqual({ t: 'rect', x: -50, y: 12.3, w: SCENE_CANVAS.width + 100, h: 50, rx: 0, fill: 'blue' });
  });

  it('accepts path data only when it is drawing commands and numbers', () => {
    const good = 'M10 10 L20 20 C 1,2 3,4 5,6 q-1.5 2 3 4 a5 5 0 0 1 10 0 Z';
    const bad = [
      'M0 0"/><script>alert(1)</script>',
      'M0 0 url(x)',
      'javascript:alert(1)',
      'M0 0 <',
      '',
      'M' + ' 1'.repeat(SCENE_LIMITS.pathLength),
      'L10 10',
    ];
    const scene = ok({
      ...base,
      objects: [{ shapes: [{ t: 'path', d: good, fill: 'blue' }, ...bad.map((d) => ({ t: 'path', d, fill: 'blue' }))] }],
    });
    expect(scene.objects[0]?.shapes).toHaveLength(1);
  });

  it('keeps a stroked path with no fill, and drops a path with neither', () => {
    const scene = ok({
      ...base,
      objects: [
        {
          shapes: [
            { t: 'path', d: 'M0 0L5 5', fill: 'none', stroke: 'blue', sw: 99 },
            { t: 'path', d: 'M0 0L5 5', fill: 'none' },
            { t: 'path', d: 'M0 0L5 5', fill: 'none', stroke: '#fff' },
          ],
        },
      ],
    });
    expect(scene.objects[0]?.shapes).toEqual([{ t: 'path', d: 'M0 0L5 5', fill: null, stroke: 'blue', sw: SCENE_LIMITS.maxStrokeWidth }]);
  });

  it('is idempotent: what it returns passes through again unchanged', () => {
    const once = ok({
      ...base,
      objects: [...base.objects, { shapes: [{ t: 'path', d: 'M0 0L5 5', fill: 'none', stroke: 'blue', sw: 12 }] }],
    });
    expect(ok(once)).toEqual(once);
  });

  it('ignores unknown shape types and extra properties', () => {
    const scene = ok({
      ...base,
      objects: [
        {
          onclick: 'alert(1)',
          shapes: [
            { t: 'image', href: 'https://example.com/x.png' },
            { t: 'text', text: 'hello' },
            { t: 'circle', cx: 5, cy: 5, r: 5, fill: 'blue', style: 'x', onload: 'y' },
          ],
        },
      ],
    });
    expect(scene.objects).toEqual([{ word: null, shapes: [{ t: 'circle', cx: 5, cy: 5, r: 5, fill: 'blue' }] }]);
  });

  it('limits how many objects and shapes a scene can hold', () => {
    const shape = { t: 'circle', cx: 5, cy: 5, r: 5, fill: 'blue' };
    const scene = ok({
      ...base,
      objects: Array.from({ length: 40 }, () => ({ shapes: Array.from({ length: 40 }, () => shape) })),
    });
    expect(scene.objects).toHaveLength(SCENE_LIMITS.maxObjects);
    expect(scene.objects[0]?.shapes).toHaveLength(SCENE_LIMITS.maxShapesPerObject);
  });

  it('keeps a tappable word only if it is a short Greek word', () => {
    const shapes = [{ t: 'circle', cx: 5, cy: 5, r: 5, fill: 'blue' }];
    const scene = ok({
      ...base,
      objects: [
        { word: '  σύννεφο ', shapes },
        { word: 'cloud', shapes },
        { word: '<b>νερό</b>', shapes },
        { word: 'α'.repeat(40), shapes },
        { word: 7, shapes },
        { word: 'κόκκινη ομπρέλα', shapes },
      ],
    });
    expect(scene.objects.map((o) => o.word)).toEqual(['σύννεφο', null, null, null, null, 'κόκκινη ομπρέλα']);
  });

  it('removes any object that claims to be the lesson object: the app draws that one', () => {
    const scene = ok({
      ...base,
      objects: [...base.objects, { word: 'παπί', shapes: [{ t: 'circle', cx: 5, cy: 5, r: 5, fill: 'yellow' }] }],
    });
    expect(scene.objects.map((o) => o.word)).toEqual([null, 'ομπρέλα']);
  });

  it('keeps the lesson object inside the canvas and within its size limits', () => {
    const tiny = ok({ ...base, lessonObject: { x: -500, y: 9999, w: 1 } }).lessonObject;
    expect(tiny.w).toBe(SCENE_LIMITS.minObjectWidth);
    expect(tiny.x).toBe(0);
    expect(tiny.y + tiny.w * opts.objectAspect).toBeLessThanOrEqual(SCENE_CANVAS.height);

    const huge = ok({ ...base, lessonObject: { x: 9999, y: -5, w: 9999 } }).lessonObject;
    expect(huge.w).toBe(SCENE_LIMITS.maxObjectWidth);
    expect(huge.x + huge.w).toBeLessThanOrEqual(SCENE_CANVAS.width);
    expect(huge.y).toBe(0);
  });

  it('places the lesson object in the middle when no placement is given', () => {
    const placed = ok({ ...base, lessonObject: undefined }).lessonObject;
    expect(placed.x + placed.w / 2).toBeCloseTo(SCENE_CANVAS.width / 2, 0);
  });

  it('never lets hostile strings through in any field', () => {
    const hostile = '"><img src=x onerror=alert(1)>';
    const scene = ok({
      background: hostile,
      objects: [
        { word: hostile, shapes: [{ t: 'circle', cx: 5, cy: 5, r: 5, fill: 'blue' }] },
        { word: 'νερό', shapes: [{ t: 'path', d: hostile, fill: 'blue' }, { t: 'rect', x: 0, y: 0, w: 5, h: 5, fill: hostile }] },
      ],
      lessonObject: { x: hostile, y: hostile, w: hostile },
    });
    expect(JSON.stringify(scene)).not.toMatch(/[<>"]\s*img|onerror|script/);
  });
});

describe('sanitizeShapes', () => {
  it('is the same check used for catalogue objects', () => {
    expect(sanitizeShapes([{ t: 'ellipse', cx: 52, cy: 68, rx: 40, ry: 24, fill: 'yellow' }, { t: 'blob' }], { width: 136, height: 100 })).toEqual([
      { t: 'ellipse', cx: 52, cy: 68, rx: 40, ry: 24, fill: 'yellow' },
    ]);
  });
});
