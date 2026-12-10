/**
 * Where the chant is while it plays. This is the state of something being
 * played, like the position of a tape: it is not part of the child's place
 * in the lesson and is not saved.
 */
export interface Chant {
  /** The beat being said, or the one that will be said next. */
  at: number;
  playing: boolean;
}

export const chantStart: Chant = { at: 0, playing: false };

/** `play`, `pause` and `restart` are the child's buttons; `said` arrives when a beat has been said to its end. */
export type ChantEvent = 'play' | 'pause' | 'restart' | 'said';

export function chantStep(chant: Chant, event: ChantEvent, beats: number): Chant {
  switch (event) {
    case 'play':
      return chant.playing ? chant : { ...chant, playing: true };
    case 'pause':
      return chant.playing ? { ...chant, playing: false } : chant;
    case 'restart':
      return { at: 0, playing: true };
    case 'said':
      if (!chant.playing) return chant;
      // After the last beat the chant is over: it stops by itself and is ready to start again.
      return chant.at + 1 >= beats ? chantStart : { at: chant.at + 1, playing: true };
  }
}

/** True for the step on which the chant reached its end. */
export function chantEnded(before: Chant, event: ChantEvent, beats: number): boolean {
  return event === 'said' && before.playing && before.at + 1 >= beats;
}

/** The beat to show as lit: the one being said, or the one the chant is paused on. None before it starts or after it ends. */
export function litBeat(chant: Chant): number | null {
  return chant.playing || chant.at > 0 ? chant.at : null;
}
