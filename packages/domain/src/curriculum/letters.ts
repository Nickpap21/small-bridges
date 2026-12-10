/**
 * School letters: the lowercase Greek letters of the lessons, drawn as pen
 * strokes in the order and direction a child writes them. One drawing is used
 * for word cards, finger tracing and the worksheet, so they always agree.
 *
 * Units: the x-height is 100. The baseline is y = 0 and y grows downward, so
 * the top of a small letter is y = -100. Coordinates are the centre of the pen
 * line; the painted letter is wider by half the stroke on each side.
 *
 * Status: first drawing, pending review by a teacher against the school book.
 * Letters arrive unit by unit; a word with a letter that is not here yet is
 * set in the fallback typeface instead.
 */
export const LETTER_METRICS = {
  xHeight: 100,
  baseline: 0,
  /** Highest point of an accent. */
  accentTop: -158,
  /** Clear space between the centre lines of neighbouring letters. */
  gap: 42,
  /** Pen width for word cards. */
  strokeWidth: 24,
} as const;

interface Glyph {
  width: number;
  strokes: readonly string[];
  /** Where an accent sits, if the letter can carry one. */
  accentX?: number;
}

const GLYPHS: Record<string, Glyph> = {
  α: {
    width: 106,
    strokes: ['M84 -50A42 50 0 1 0 0 -50A42 50 0 1 0 84 -50Z', 'M84 -100V-26Q84 0 106 0'],
    accentX: 44,
  },
  ι: { width: 26, strokes: ['M0 -100V-26Q0 0 26 0'], accentX: 2 },
  ν: { width: 76, strokes: ['M0 -100L38 0L76 -100'] },
  π: { width: 88, strokes: ['M0 -100H88', 'M20 -100V0', 'M68 -100V0'] },
  τ: { width: 72, strokes: ['M0 -100H72', 'M34 -100V-26Q34 0 60 0'] },
};

const ACCENTED: Record<string, string> = { ά: 'α', ί: 'ι' };

function accent(x: number): string {
  return `M${x} -132L${x + 12} ${LETTER_METRICS.accentTop}`;
}

function glyphFor(char: string): Glyph | null {
  const base = ACCENTED[char];
  if (base) {
    const glyph = GLYPHS[base];
    if (!glyph || glyph.accentX === undefined) return null;
    return { width: glyph.width, strokes: [...glyph.strokes, accent(glyph.accentX)] };
  }
  return GLYPHS[char] ?? null;
}

export interface PlacedLetter {
  char: string;
  /** Left edge of the letter's centre lines within the word. */
  x: number;
  width: number;
  /** Path data in the letter's own coordinates, in writing order. */
  strokes: readonly string[];
}

export interface WordLayout {
  letters: PlacedLetter[];
  width: number;
}

/** Every letter that has a drawing, accented forms included. */
export function drawnLetters(): string[] {
  return [...Object.keys(GLYPHS), ...Object.keys(ACCENTED)];
}

/** Lays a word out left to right, or returns null if any letter is not drawn yet. */
export function layoutWord(word: string): WordLayout | null {
  const chars = [...word.normalize('NFC')];
  if (chars.length === 0) return null;
  const letters: PlacedLetter[] = [];
  let x = 0;
  for (const char of chars) {
    const glyph = glyphFor(char);
    if (!glyph) return null;
    letters.push({ char, x, width: glyph.width, strokes: glyph.strokes });
    x += glyph.width + LETTER_METRICS.gap;
  }
  return { letters, width: x - LETTER_METRICS.gap };
}
