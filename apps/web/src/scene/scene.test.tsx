import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BACKGROUND, PALETTE, hidingPlace } from '@small-bridges/domain';
import { ColouringSvg } from './ColouringSvg';
import { LessonObjectSvg } from './LessonObjectSvg';
import { SceneSvg } from './SceneSvg';
import { bundledLesson } from '../content/bundled';
import { WorksheetSheet } from '../gonios/WorksheetPage';
import '../i18n';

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

  it('is the same drawing on the colouring page, on a puzzle piece, and where it hides', () => {
    const expected = objectGeometry(alone);
    const page = renderToStaticMarkup(
      <ColouringSvg scene={picture.scene} object={picture.object} fills={{}} label="x" objectLabel="x" regionLabel={() => 'x'} onPaint={() => undefined} onTouchObject={() => undefined} />,
    );
    const piece = renderToStaticMarkup(<SceneSvg scene={picture.scene} object={picture.object} part={{ left: 0, top: 0, right: 245, bottom: 244 }} />);
    const place = hidingPlace(picture.scene, picture.object);
    const hiding = renderToStaticMarkup(<SceneSvg scene={picture.scene} object={picture.object} label="x" placement={place.placement} behind={place.behind} />);
    expect(objectGeometry(page)).toEqual(expected);
    expect(objectGeometry(piece)).toEqual(expected);
    expect(objectGeometry(hiding)).toEqual(expected);
  });

  it('is the same drawing on the printed worksheet, as lines in the picture and in colour at the foot of the page', () => {
    const expected = objectGeometry(alone);
    const sheet = renderToStaticMarkup(<WorksheetSheet lesson={bundledLesson.lesson} object={picture.object} draft={bundledLesson.draft} />);
    const drawn = [...sheet.matchAll(/<g[^>]*data-lesson-object="duck"[^>]*>.*?<\/g>/gs)].map(([group]) => group);
    expect(drawn).toHaveLength(2);
    for (const group of drawn) expect(objectGeometry(group)).toEqual(expected);
    // The picture to colour is black lines on white; only the small object at the foot keeps its colours.
    const [toColour = ''] = sheet.split('<footer');
    expect([...new Set([...toColour.matchAll(/#[0-9A-Fa-f]{6}/g)].map(([hex]) => hex.toUpperCase()))].sort()).toEqual(['#1A1A1A', '#FFFFFF']);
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

describe('the printed worksheet', () => {
  const sheet = renderToStaticMarkup(<WorksheetSheet lesson={bundledLesson.lesson} object={picture.object} draft={bundledLesson.draft} />);
  const text = sheet.replace(/<svg.*?<\/svg>/gs, '').replace(/<[^>]+>/g, '|');

  it('carries the lesson\'s own word, syllables and other words, and nothing to count or time', () => {
    expect(text).toContain('Γλώσσα Α΄ · παπί');
    expect(sheet).toContain('>παπί παπί</text>');
    expect(text).toContain('|πα + πί =|');
    expect(text).toContain('Κυκλώνω τη λέξη «παπί».');
    for (const word of ['παπί', ...bundledLesson.lesson.otherWords]) expect(text).toContain(`|${word}|`);
    expect(text).not.toMatch(/\d+\s*\/\s*\d+|βαθμ|πόντ|λεπτά/);
  });

  it('describes the picture for a screen reader', () => {
    expect(sheet).toContain('aria-label="Η εικόνα του μαθήματος για χρωμάτισμα"');
  });
});

describe('the colouring page', () => {
  const page = (fills: Record<string, 'blue' | 'sage'>) =>
    renderToStaticMarkup(
      <ColouringSvg
        scene={picture.scene}
        object={picture.object}
        fills={fills}
        label="Η εικόνα"
        objectLabel="Το παπί"
        regionLabel={(word, colour) => `${word ?? 'κομμάτι'}:${colour ?? 'άσπρο'}`}
        onPaint={() => undefined}
        onTouchObject={() => undefined}
      />,
    );

  it('starts as ink on white, with the lesson object already in its own colours', () => {
    const blank = page({});
    const duck = /<g[^>]*data-lesson-object="duck"[^>]*>(.*?)<\/g>/s.exec(blank)?.[1] ?? '';
    const rest = blank.replace(duck, '');
    expect(new Set([...rest.matchAll(/#[0-9A-Fa-f]{6}/g)].map(([hex]) => hex.toUpperCase()))).toEqual(new Set(['#263247', '#FFFFFF']));
    expect(duck).toContain(PALETTE.yellow);
  });

  it('makes every shape with an inside a button that says what it is and what colour it has', () => {
    const coloured = page({ [BACKGROUND]: 'blue', '2-0': 'sage' });
    expect(coloured).toMatch(new RegExp(`fill="${PALETTE.blue}"[^>]*data-region="background"`));
    expect(coloured).toMatch(new RegExp(`fill="${PALETTE.sage}"[^>]*data-region="2-0"`));
    expect(coloured).toContain('aria-label="σύννεφο:sage"');
    expect(coloured).toContain('aria-label="κομμάτι:άσπρο"');
    // The lesson object is not something to colour: it is a button that says its word.
    expect(coloured).toContain('aria-label="Το παπί"');
    expect(coloured).not.toContain('data-region="lesson');
  });
});

describe('the picture in hide-and-seek', () => {
  const place = hidingPlace(picture.scene, picture.object);
  const markup = renderToStaticMarkup(<SceneSvg scene={picture.scene} object={picture.object} label="x" placement={place.placement} behind={place.behind} lifted="σύννεφο" />);

  it('draws the lesson object just beneath the thing it hides behind, and nowhere else', () => {
    expect(place.behind).not.toBeNull();
    expect(markup.match(/data-lesson-object/g)).toHaveLength(1);
    const groups = [...markup.matchAll(/<g[^>]*(data-lesson-object|class="[^"]*thing[^"]*")/g)].map(([, kind]) => (kind === 'data-lesson-object' ? 'object' : 'thing'));
    expect(groups.indexOf('object')).toBe(place.behind);
  });

  it('lifts only the thing that was touched', () => {
    expect(markup.match(/lifted/g)).toHaveLength(1);
    expect(markup).toMatch(/class="[^"]*lifted[^"]*"[^>]*data-word="σύννεφο"/);
  });
});
