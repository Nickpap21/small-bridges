import { describe, expect, it } from 'vitest';
import { LETTER_METRICS, drawnLetters, layoutWord } from './letters';

describe('school letters', () => {
  it('can draw every letter of the first three lessons and their other words', () => {
    for (const word of ['παπί', 'πίτα', 'πατάτα', 'πανί', 'πα', 'πί', 'τα', 'τά']) {
      expect(layoutWord(word), word).not.toBeNull();
    }
  });

  it('returns nothing for a word with a letter that is not drawn yet, so the caller can fall back to a typeface', () => {
    expect(layoutWord('ομπρέλα')).toBeNull();
    expect(layoutWord('')).toBeNull();
    expect(layoutWord('papi')).toBeNull();
  });

  it('lays letters out left to right without overlap', () => {
    const word = layoutWord('παπί');
    expect(word).not.toBeNull();
    if (!word) return;
    expect(word.letters.map((l) => l.char)).toEqual(['π', 'α', 'π', 'ί']);
    for (let i = 1; i < word.letters.length; i++) {
      const prev = word.letters[i - 1];
      const next = word.letters[i];
      if (!prev || !next) throw new Error('missing letter');
      expect(next.x).toBeGreaterThanOrEqual(prev.x + prev.width);
    }
    const last = word.letters.at(-1);
    expect(word.width).toBe((last?.x ?? 0) + (last?.width ?? 0));
  });

  it('draws an accented vowel as the vowel plus one more stroke', () => {
    const plain = layoutWord('πι')?.letters[1];
    const accented = layoutWord('πί')?.letters[1];
    expect(accented?.strokes.length).toBe((plain?.strokes.length ?? 0) + 1);
    expect(accented?.strokes.slice(0, -1)).toEqual(plain?.strokes);
  });

  it('gives the same strokes for a letter wherever it appears', () => {
    const a = layoutWord('παπί')?.letters[0]?.strokes;
    const b = layoutWord('πίτα')?.letters[0]?.strokes;
    expect(a).toEqual(b);
  });

  it('uses only safe path data', () => {
    for (const char of drawnLetters()) {
      for (const stroke of layoutWord(char)?.letters[0]?.strokes ?? []) {
        expect(stroke).toMatch(/^[MLHVCQAZmlhvcqaz0-9\s,.-]+$/);
      }
    }
  });

  it('describes the writing lines so pictures, tracing and the worksheet agree', () => {
    expect(LETTER_METRICS.xHeight).toBe(100);
    expect(LETTER_METRICS.accentTop).toBeLessThan(-LETTER_METRICS.xHeight);
  });
});
