import type { Utterance } from './speech';

/**
 * Writing a word with keys, for a child who writes that way. The keys are
 * the letters of a Greek keyboard in their usual rows, so what the child
 * learns here is where the letters are on a real one.
 */
export const KEY_ROWS = [
  ['ς', 'ε', 'ρ', 'τ', 'υ', 'θ', 'ι', 'ο', 'π'],
  ['α', 'σ', 'δ', 'φ', 'γ', 'η', 'ξ', 'κ', 'λ'],
  ['ζ', 'χ', 'ψ', 'ω', 'β', 'ν', 'μ'],
] as const;

const KEYS: readonly string[] = KEY_ROWS.flat();

/** The same rows as a keyboard set to English names them, so a place can be found whatever language the device is set to. */
const PLACE_ROWS = ['WERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];

/**
 * The letter at a place on a real keyboard (`code` as a browser reports it,
 * such as `KeyP`), or null. A child with a keyboard presses the same places
 * as on the screen, whichever language the device types in.
 */
export function keyAt(code: string): string | null {
  const name = /^Key([A-Z])$/.exec(code)?.[1];
  if (!name) return null;
  for (const [row, places] of PLACE_ROWS.entries()) {
    const at = places.indexOf(name);
    if (at !== -1) return KEY_ROWS[row]?.[at] ?? null;
  }
  return null;
}

export interface Typing {
  /** The letters of the word, as they are written in it. */
  targets: string[];
  /** How many of them are written. */
  written: number;
  /** The key that was pressed last when it was not the next letter. It lies low until another key is pressed. */
  sunk: string | null;
}

export function startTyping(letters: readonly string[]): Typing {
  return { targets: [...letters], written: 0, sunk: null };
}

export function typingFinished(typing: Typing): boolean {
  return typing.written >= typing.targets.length;
}

/** A letter without its accent, and one sigma for both. The accent belongs to the word; the app writes it. */
function plain(letter: string): string {
  return letter.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace('ς', 'σ');
}

/**
 * The child presses a key. The next letter of the word is written and said.
 * Any other key writes nothing: it lies low and the app says that letter.
 * That is all that happens, and the child can press again straight away.
 */
export function pressKey(typing: Typing, key: string): { typing: Typing; say: Utterance[] } {
  const next = typing.targets[typing.written];
  if (next === undefined || !KEYS.includes(key)) return { typing, say: [] };
  if (plain(key) !== plain(next)) return { typing: { ...typing, sunk: key }, say: [{ kind: 'letter', text: key }] };
  const after: Typing = { ...typing, written: typing.written + 1, sunk: null };
  const say: Utterance[] = [{ kind: 'letter', text: next }];
  if (typingFinished(after)) say.push({ kind: 'word', text: after.targets.join('') });
  return { typing: after, say };
}
