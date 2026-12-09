import { describe, expect, it } from 'vitest';
import { PALETTE, colouringPots, isPaletteColour } from './palette';

describe('palette', () => {
  it('holds only the paper colours of direction Γ, as hex values', () => {
    expect(PALETTE.ink).toBe('#263247');
    expect(PALETTE.paper).toBe('#FFFDF8');
    expect(PALETTE.yellow).toBe('#F2BD3C');
    for (const hex of Object.values(PALETTE)) {
      expect(hex).toMatch(/^#[0-9A-F]{6}$/);
    }
  });

  it('recognises a palette name and nothing else', () => {
    expect(isPaletteColour('sage')).toBe(true);
    expect(isPaletteColour('#ff0000')).toBe(false);
    expect(isPaletteColour('red')).toBe(false);
    expect(isPaletteColour(7)).toBe(false);
    expect(isPaletteColour('toString')).toBe(false);
  });

  it('gives the colouring page six pots, all from the palette', () => {
    expect(colouringPots).toEqual(['yellow', 'terracotta', 'sage', 'blue', 'sky', 'kraft']);
    expect(colouringPots.every(isPaletteColour)).toBe(true);
  });
});
