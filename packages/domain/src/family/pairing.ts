/**
 * Pairing a tablet with a family. The tablet asks for a code and shows it;
 * a signed-in guardian types it on their own device. Only then does the
 * tablet get a token of its own. The child has no account (ADR 0007).
 *
 * The code is typed by someone who is signed in, so every try has a name on
 * it and can be counted. A code typed on the tablet could be tried by anyone.
 */

const MINUTE = 60_000;

export const PAIRING_MINUTES = 10;

export interface Pairing {
  expiresAt: number;
  /** The family whose guardian typed the code, once one has. */
  familyId: string | null;
}

export function startPairing(now: number): Pairing {
  return { expiresAt: now + PAIRING_MINUTES * MINUTE, familyId: null };
}

export type PairingState = 'waiting' | 'claimed' | 'expired';

export function pairingState(pairing: Pairing, now: number): PairingState {
  if (!(now < pairing.expiresAt)) return 'expired';
  return pairing.familyId === null ? 'waiting' : 'claimed';
}

export const PAIRING_TRIES = 5;
export const PAIRING_TRY_MINUTES = 10;

/** Whether a guardian may type another code, given when they typed codes lately. */
export function mayTryPairing(triedAt: readonly number[], now: number): boolean {
  const since = now - PAIRING_TRY_MINUTES * MINUTE;
  return triedAt.filter((at) => at > since).length < PAIRING_TRIES;
}
