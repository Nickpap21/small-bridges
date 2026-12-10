import { describe, expect, it } from 'vitest';
import { sanitizeLessonObject } from './lesson-object';

const duck = {
  id: 'duck',
  viewBox: [-6, 6, 136, 100],
  description: 'a yellow duck facing right',
  shapes: [
    { t: 'ellipse', cx: 52, cy: 68, rx: 40, ry: 24, fill: 'yellow' },
    { t: 'circle', cx: 90, cy: 31, r: 3.2, fill: 'ink' },
  ],
};

describe('sanitizeLessonObject', () => {
  it('accepts a catalogue entry and works out its aspect', () => {
    const result = sanitizeLessonObject(duck);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.object.id).toBe('duck');
      expect(result.object.viewBox).toEqual({ x: -6, y: 6, width: 136, height: 100 });
      expect(result.object.aspect).toBeCloseTo(100 / 136);
      expect(result.object.shapes).toHaveLength(2);
    }
  });

  it('rejects an entry with no id, a bad view box, or no usable shapes', () => {
    expect(sanitizeLessonObject({ ...duck, id: 'Duck!' }).ok).toBe(false);
    expect(sanitizeLessonObject({ ...duck, viewBox: [0, 0, 0, 100] }).ok).toBe(false);
    expect(sanitizeLessonObject({ ...duck, viewBox: 'big' }).ok).toBe(false);
    expect(sanitizeLessonObject({ ...duck, shapes: [{ t: 'image' }] }).ok).toBe(false);
    expect(sanitizeLessonObject(null).ok).toBe(false);
  });

  it('reads back what it wrote: a stored object is accepted and comes out the same', () => {
    const first = sanitizeLessonObject(duck);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const second = sanitizeLessonObject(JSON.parse(JSON.stringify(first.object)));
    expect(second).toEqual(first);
  });
});
