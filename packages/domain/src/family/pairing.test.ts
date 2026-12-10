import { describe, expect, it } from 'vitest';
import { PAIRING_MINUTES, PAIRING_TRIES, PAIRING_TRY_MINUTES, mayTryPairing, pairingState, startPairing } from './pairing';
import { SESSION_DAYS, sessionState, startSession } from './session';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const NOW = Date.UTC(2026, 11, 10, 9, 0);

describe('pairing a tablet', () => {
  it('starts on the tablet, which waits ten minutes for a guardian to type its code', () => {
    const pairing = startPairing(NOW);
    expect(pairing).toEqual({ expiresAt: NOW + PAIRING_MINUTES * MINUTE, familyId: null });
    expect(PAIRING_MINUTES).toBe(10);
    expect(pairingState(pairing, NOW + MINUTE)).toBe('waiting');
  });

  it('is over when its time is over, whether or not anyone typed the code', () => {
    const pairing = startPairing(NOW);
    expect(pairingState(pairing, pairing.expiresAt)).toBe('expired');
    expect(pairingState({ ...pairing, familyId: 'f1' }, pairing.expiresAt)).toBe('expired');
  });

  it('belongs to a family once a guardian of that family typed the code in time', () => {
    expect(pairingState({ ...startPairing(NOW), familyId: 'f1' }, NOW + MINUTE)).toBe('claimed');
  });

  it('lets one guardian try five codes in ten minutes, so a tablet’s code cannot be found by trying', () => {
    expect([PAIRING_TRIES, PAIRING_TRY_MINUTES]).toEqual([5, 10]);
    const tried = [0, 1, 2, 3, 4].map((minutes) => NOW + minutes * MINUTE);
    expect(mayTryPairing(tried.slice(0, 4), NOW + 5 * MINUTE)).toBe(true);
    expect(mayTryPairing(tried, NOW + 5 * MINUTE)).toBe(false);
    expect(mayTryPairing(tried, NOW + 10 * MINUTE)).toBe(true);
  });
});

describe('a guardian’s session', () => {
  it('lasts thirty days from sign-in', () => {
    expect(startSession(NOW)).toEqual({ expiresAt: NOW + SESSION_DAYS * DAY });
    expect(SESSION_DAYS).toBe(30);
  });

  it('is good until its last moment and over after it', () => {
    const session = startSession(NOW);
    expect(sessionState(session, NOW + DAY)).toBe('good');
    expect(sessionState(session, session.expiresAt - 1)).toBe('good');
    expect(sessionState(session, session.expiresAt)).toBe('over');
    expect(sessionState({ expiresAt: Number.NaN }, NOW)).toBe('over');
  });
});
