/** A guardian stays signed in on a device for this long, then signs in again with a new code. */
export const SESSION_DAYS = 30;

const DAY = 24 * 60 * 60 * 1000;

export interface Session {
  expiresAt: number;
}

export function startSession(now: number): Session {
  return { expiresAt: now + SESSION_DAYS * DAY };
}

export function sessionState(session: Session, now: number): 'good' | 'over' {
  return now < session.expiresAt ? 'good' : 'over';
}
