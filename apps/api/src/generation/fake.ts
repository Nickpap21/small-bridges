import type { GenerationRequest } from '@small-bridges/domain';
import type { Generator } from './generator';

/**
 * A generator that reaches nobody (ADR 0016). It is what CI and previews
 * run on: the same request in, the same kind of answer out, through the
 * same checks as a model's. It does not read the interest; its pictures are
 * a hill, a tree, a house and the sun, in three arrangements, so that
 * «Άλλη εκδοχή» has something else to show.
 */

interface Arrangement {
  sentence: (name: string) => string;
  description: string;
  /** Where the tree and the house stand, and where the lesson's object goes. */
  tree: number;
  house: number;
  object: { x: number; y: number };
  sun: number;
}

const ARRANGEMENTS: Arrangement[] = [
  { sentence: (name) => `${name} είναι κοντά στο δέντρο.`, description: 'Ένας λόφος με ένα δέντρο και ένα σπίτι. Ψηλά είναι ο ήλιος.', tree: 110, house: 560, object: { x: 250, y: 250 }, sun: 620 },
  { sentence: (name) => `${name} είναι δίπλα στο σπίτι.`, description: 'Ένα σπίτι και ένα δέντρο πάνω σε έναν λόφο. Ο ήλιος είναι ψηλά.', tree: 600, house: 90, object: { x: 300, y: 250 }, sun: 120 },
  { sentence: (name) => `${name} είναι κάτω από τον ήλιο.`, description: 'Ο ήλιος πάνω από έναν λόφο. Δίπλα είναι ένα δέντρο και ένα σπίτι.', tree: 80, house: 250, object: { x: 470, y: 250 }, sun: 560 },
];

function capital(text: string): string {
  return text.charAt(0).toLocaleUpperCase('el') + text.slice(1);
}

function picture(request: GenerationRequest, arrangement: Arrangement) {
  const { word, article } = request.lesson;
  const { tree, house, object, sun } = arrangement;
  return {
    fits: true,
    sentence: arrangement.sentence(capital(`${article} ${word}`)),
    caption: { tag: 'ΕΙΚΟΝΑ', text: `Να ${article} ${word}!` },
    description: arrangement.description,
    scene: {
      background: 'sky',
      objects: [
        { word: '', shapes: [{ t: 'ellipse', cx: 368, cy: 520, rx: 520, ry: 150, fill: 'sage' }] },
        { word: 'ήλιος', shapes: [{ t: 'circle', cx: sun, cy: 90, r: 46, fill: 'yellow' }] },
        {
          word: 'δέντρο',
          shapes: [
            { t: 'rect', x: tree + 22, y: 300, w: 20, h: 90, rx: 6, fill: 'kraft' },
            { t: 'circle', cx: tree + 32, cy: 268, r: 56, fill: 'green' },
          ],
        },
        {
          word: 'σπίτι',
          shapes: [
            { t: 'rect', x: house, y: 300, w: 120, h: 92, rx: 6, fill: 'paper' },
            { t: 'path', d: `M${house - 12} 304L${house + 60} 244L${house + 132} 304Z`, fill: 'terracotta', stroke: 'none', sw: 0 },
            { t: 'rect', x: house + 46, y: 340, w: 28, h: 52, rx: 4, fill: 'blue' },
          ],
        },
      ],
      lessonObject: { x: object.x, y: object.y, w: 180 },
    },
  };
}

export function fakeGenerator(): Generator {
  /** How many pictures were asked for the same word and interest: the next one is the next arrangement. */
  const asked = new Map<string, number>();
  return {
    generate(request, signal) {
      if (signal.aborted) return Promise.resolve({ ok: false, why: 'stopped' });
      const about = `${request.lesson.word}\n${request.interest}`;
      const turn = asked.get(about) ?? 0;
      asked.set(about, turn + 1);
      const arrangement = ARRANGEMENTS[turn % ARRANGEMENTS.length] ?? ARRANGEMENTS[0];
      if (!arrangement) return Promise.resolve({ ok: false, why: 'unavailable' });
      return Promise.resolve({ ok: true, output: picture(request, arrangement) });
    },
  };
}
