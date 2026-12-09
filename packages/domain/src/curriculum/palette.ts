/**
 * The paper colours of direction Γ. Scenes, lesson objects and the colouring
 * page may use these names and nothing else (ADR 0004).
 */
export const PALETTE = {
  ink: '#263247',
  paper: '#FFFDF8',
  green: '#3E6B57',
  yellow: '#F2BD3C',
  yellowDeep: '#D99E22',
  terracotta: '#C95F45',
  kraft: '#D8B88A',
  blue: '#4F8FA3',
  sky: '#BFD6DC',
  sage: '#7FA58E',
  mist: '#DCEAEE',
} as const;

export type PaletteColour = keyof typeof PALETTE;

export function isPaletteColour(value: unknown): value is PaletteColour {
  return typeof value === 'string' && Object.hasOwn(PALETTE, value);
}

/** The six pots on the colouring page, in the order they are laid out. */
export const colouringPots: readonly PaletteColour[] = ['yellow', 'terracotta', 'sage', 'blue', 'sky', 'kraft'];
