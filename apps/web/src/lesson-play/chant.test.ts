import { describe, expect, it } from 'vitest';
import { chantEnded, chantStart, chantStep, litBeat, type Chant, type ChantEvent } from './chant';

const run = (events: ChantEvent[], beats = 3) => events.reduce<Chant>((chant, event) => chantStep(chant, event, beats), chantStart);

describe('the chant', () => {
  it('waits for the child to start it, with nothing lit', () => {
    expect(chantStart).toEqual({ at: 0, playing: false });
    expect(litBeat(chantStart)).toBeNull();
    expect(chantStep(chantStart, 'said', 3)).toBe(chantStart);
  });

  it('goes beat by beat as each one is said', () => {
    expect(run(['play'])).toEqual({ at: 0, playing: true });
    expect(litBeat(run(['play']))).toBe(0);
    expect(run(['play', 'said'])).toEqual({ at: 1, playing: true });
    expect(run(['play', 'said', 'said'])).toEqual({ at: 2, playing: true });
  });

  it('stops where it is on pause and goes on from there', () => {
    const paused = run(['play', 'said', 'pause']);
    expect(paused).toEqual({ at: 1, playing: false });
    expect(litBeat(paused)).toBe(1);
    expect(chantStep(paused, 'said', 3)).toBe(paused);
    expect(chantStep(paused, 'play', 3)).toEqual({ at: 1, playing: true });
  });

  it('starts over on «Από την αρχή», playing', () => {
    expect(run(['play', 'said', 'said', 'restart'])).toEqual({ at: 0, playing: true });
    expect(run(['play', 'said', 'pause', 'restart'])).toEqual({ at: 0, playing: true });
  });

  it('ends after the last beat: it stops by itself, once, and does not loop', () => {
    const last = run(['play', 'said', 'said']);
    expect(chantEnded(last, 'said', 3)).toBe(true);
    expect(chantStep(last, 'said', 3)).toEqual(chantStart);
    expect(chantEnded(run(['play', 'said']), 'said', 3)).toBe(false);
    expect(chantEnded(chantStart, 'said', 3)).toBe(false);
    expect(chantEnded(last, 'pause', 3)).toBe(false);
  });
});
