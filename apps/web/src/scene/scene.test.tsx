import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PALETTE } from '@small-bridges/domain';
import { LessonObjectSvg } from './LessonObjectSvg';
import { SceneSvg } from './SceneSvg';
import { bundledLesson } from '../content/bundled';

const picture = { scene: bundledLesson.draft.scene, object: bundledLesson.object, description: bundledLesson.draft.description };

/** The geometry of the lesson object as it was drawn, without colours or line widths. */
function objectGeometry(markup: string): string[] {
  const group = /<g[^>]*data-lesson-object="duck"[^>]*>(.*?)<\/g>/s.exec(markup)?.[1] ?? '';
  return [...group.matchAll(/<(path|circle|ellipse|rect)([^>]*)>/g)].map(([, tag, attrs]) => {
    const geometry = [...(attrs ?? '').matchAll(/(?<=\s)(d|cx|cy|r|rx|ry|x|y|width|height)="([^"]*)"/g)].map(([, k, v]) => `${k}=${v}`);
    return `${tag} ${geometry.join(' ')}`;
  });
}

describe('the lesson object', () => {
  const alone = renderToStaticMarkup(<LessonObjectSvg object={picture.object} width={170} />);
  const aloneOutline = renderToStaticMarkup(<LessonObjectSvg object={picture.object} width={170} mode="outline" />);
  const inPicture = renderToStaticMarkup(<SceneSvg scene={picture.scene} object={picture.object} label="x" />);
  const inOutline = renderToStaticMarkup(<SceneSvg scene={picture.scene} object={picture.object} mode="outline" label="x" />);

  it('is the same drawing on its own, in the picture, and in the outline for colouring and the worksheet', () => {
    const expected = objectGeometry(alone);
    expect(expected).toHaveLength(picture.object.shapes.length);
    expect(objectGeometry(aloneOutline)).toEqual(expected);
    expect(objectGeometry(inPicture)).toEqual(expected);
    expect(objectGeometry(inOutline)).toEqual(expected);
  });

  it('is placed by the scene, never drawn by it', () => {
    expect(picture.scene.objects.some((o) => o.word === 'παπί')).toBe(false);
    expect(inPicture.match(/data-lesson-object/g)).toHaveLength(1);
  });
});

describe('a drawn scene', () => {
  const markup = renderToStaticMarkup(<SceneSvg scene={picture.scene} object={picture.object} label={picture.description} />);

  it('uses palette colours only', () => {
    const allowed = new Set<string>([...Object.values(PALETTE), '#3C2D19']);
    const used = [...markup.matchAll(/#[0-9A-Fa-f]{6}/g)].map(([hex]) => hex.toUpperCase());
    expect(used.length).toBeGreaterThan(0);
    for (const hex of used) expect(allowed.has(hex), hex).toBe(true);
  });

  it('marks tappable things with their word and describes itself for screen readers', () => {
    expect(markup).toContain('data-word="σύννεφο"');
    expect(markup).toContain('data-word="ομπρέλα"');
    expect(markup).toContain(`aria-label="${picture.description}"`);
  });

  it('draws the outline version in ink on white with no colour fills', () => {
    const outline = renderToStaticMarkup(<SceneSvg scene={picture.scene} object={picture.object} mode="outline" label="x" />);
    const used = new Set([...outline.matchAll(/#[0-9A-Fa-f]{6}/g)].map(([hex]) => hex.toUpperCase()));
    expect([...used].sort()).toEqual(['#263247', '#FFFFFF']);
  });
});
