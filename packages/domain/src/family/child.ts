/** Per-child settings that shape how every screen looks and behaves. */

export const TOKEN_SHAPES = ['triangle', 'circle', 'square'] as const;
export type TokenShape = (typeof TOKEN_SHAPES)[number];

export const WRITING_MODES = ['trace', 'cards', 'keyboard'] as const;
export type WritingMode = (typeof WRITING_MODES)[number];

export const SOUND_LEVELS = ['off', 'low', 'normal'] as const;
export type SoundLevel = (typeof SOUND_LEVELS)[number];

export const MOTION_LEVELS = ['still', 'calm', 'normal'] as const;
export type MotionLevel = (typeof MOTION_LEVELS)[number];

/** Greek needs the name in three cases: «ο Γιάννης», «Γεια σου, Γιάννη!», «του Γιάννη». */
export interface NameForms {
  nominative: string;
  vocative: string;
  genitive: string;
}
