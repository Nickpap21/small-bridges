import { shuffled } from './shuffle';
import type { Utterance } from './speech';

/**
 * Putting pieces in order: syllables into a word, letters into a word, and
 * writing a word with letter cards. One set of rules for all three.
 */
export interface Tile {
  id: string;
  text: string;
}

export interface Arrangement {
  kind: 'letter' | 'syllable';
  /** What belongs in each place, left to right. */
  targets: string[];
  /** Every piece, in the order it lies in the tray. Pieces keep their spot when others leave. */
  tiles: Tile[];
  /** The id of the piece in each place, or null while it is empty. */
  slots: (string | null)[];
  /** Pieces that were tried in a wrong place and have settled back into the tray. */
  sunk: string[];
}

export function createArrangement(kind: Arrangement['kind'], targets: readonly string[], extras: readonly string[], seed: string): Arrangement {
  const tiles = [...targets, ...extras].map((text, index): Tile => ({ id: `${kind}-${index}`, text }));
  return { kind, targets: [...targets], tiles: shuffled(tiles, seed), slots: targets.map(() => null), sunk: [] };
}

/** The pieces still lying in the tray, in tray order. */
export function trayTiles(arrangement: Arrangement): Tile[] {
  return arrangement.tiles.filter((tile) => !arrangement.slots.includes(tile.id));
}

export function arrangementSolved(arrangement: Arrangement): boolean {
  return arrangement.slots.every((slot) => slot !== null);
}

/**
 * The child taps a piece (no `slot`: it goes to the first free place that
 * wants it) or drops it on a place (`slot`). A piece that does not belong
 * there sinks back into the tray and the app says it. That is all that
 * happens after a wrong move, and the piece can be used again straight away.
 */
export function placeTile(arrangement: Arrangement, tileId: string, slot?: number): { arrangement: Arrangement; say: Utterance[] } {
  const unchanged = { arrangement, say: [] };
  const tile = trayTiles(arrangement).find((candidate) => candidate.id === tileId);
  if (!tile || arrangementSolved(arrangement)) return unchanged;

  const wants = (index: number) => arrangement.targets[index] === tile.text && arrangement.slots[index] === null;
  let place: number;
  if (slot === undefined) {
    place = arrangement.targets.findIndex((_, index) => wants(index));
  } else {
    if (!Number.isInteger(slot) || slot < 0 || slot >= arrangement.slots.length || arrangement.slots[slot] !== null) return unchanged;
    place = wants(slot) ? slot : -1;
  }

  const say: Utterance[] = [{ kind: arrangement.kind, text: tile.text }];
  if (place === -1) {
    if (arrangement.sunk.includes(tile.id)) return { arrangement, say };
    return { arrangement: { ...arrangement, sunk: [...arrangement.sunk, tile.id] }, say };
  }

  const placed: Arrangement = {
    ...arrangement,
    slots: arrangement.slots.map((current, index) => (index === place ? tile.id : current)),
    sunk: arrangement.sunk.filter((id) => id !== tile.id),
  };
  if (arrangementSolved(placed)) say.push({ kind: 'word', text: placed.targets.join('') });
  return { arrangement: placed, say };
}
