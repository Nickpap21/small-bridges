import type { PaletteColour } from '../curriculum/palette';
import { isRecord } from '../curriculum/shapes';
import { buildStageOrder, type Stage } from '../curriculum/stages';

/** Per-child settings that shape how every screen looks and behaves. */

export const TOKEN_SHAPES = ['triangle', 'circle', 'square'] as const;
export type TokenShape = (typeof TOKEN_SHAPES)[number];

/** A mark is a shape and its colour together; the child never sees one without the other. */
export const TOKEN_COLOUR: Record<TokenShape, PaletteColour> = { triangle: 'green', circle: 'terracotta', square: 'blue' };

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

export interface ChildSettings {
  name: NameForms;
  token: TokenShape;
  writingMode: WritingMode;
  /** All eight stages, `show` last. */
  stageOrder: Stage[];
  sound: SoundLevel;
  motion: MotionLevel;
}

export const NAME_LENGTH = 40;

function oneOf<T extends string>(options: readonly T[], value: unknown, fallback: T): T {
  return typeof value === 'string' && (options as readonly string[]).includes(value) ? (value as T) : fallback;
}

function nameForm(value: unknown): string {
  // Letters, spaces, hyphens and apostrophes: enough for any name, and nothing that could be markup.
  return typeof value === 'string' ? value.normalize('NFC').replace(/[^\p{L}\p{M} '’-]/gu, '').trim().slice(0, NAME_LENGTH) : '';
}

/**
 * Repairs settings read from storage or sent by a client. Unknown choices
 * fall back to the calm defaults; only a missing name makes them unusable.
 */
export function sanitizeChildSettings(raw: unknown): ChildSettings | null {
  if (!isRecord(raw) || !isRecord(raw.name)) return null;
  const nominative = nameForm(raw.name.nominative);
  if (nominative === '') return null;
  return {
    name: { nominative, vocative: nameForm(raw.name.vocative) || nominative, genitive: nameForm(raw.name.genitive) || nominative },
    token: oneOf(TOKEN_SHAPES, raw.token, 'triangle'),
    writingMode: oneOf(WRITING_MODES, raw.writingMode, 'trace'),
    stageOrder: buildStageOrder(raw.stageOrder),
    sound: oneOf(SOUND_LEVELS, raw.sound, 'normal'),
    motion: oneOf(MOTION_LEVELS, raw.motion, 'calm'),
  };
}
