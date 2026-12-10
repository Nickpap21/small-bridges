/**
 * Signing in as a guardian: an email address and a code sent to it. Nothing
 * else is asked for and nothing else is kept (ADR 0007). The rules are here;
 * making random numbers, hashing, sending and storing belong to the server.
 */

const MINUTE = 60_000;

/** The longest address the mail standards allow. */
const EMAIL_LENGTH = 254;

/**
 * One address of a plain shape, trimmed and in small letters, or null. The
 * shape is narrower than the standards on purpose: no quotes, no brackets,
 * no spaces, nothing that could add a line to a message.
 */
export function readEmail(typed: unknown): string | null {
  if (typeof typed !== 'string') return null;
  const email = typed.trim().toLowerCase();
  if (email.length > EMAIL_LENGTH) return null;
  return /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(email) && !email.includes('..') ? email : null;
}

export const CODE_LENGTH = 6;
export const CODE_MINUTES = 10;
export const CODE_TRIES = 5;

/** The code for a whole number from 0 to 999 999, which the server draws at random. */
export function codeFrom(drawn: number): string {
  if (!Number.isInteger(drawn) || drawn < 0 || drawn >= 10 ** CODE_LENGTH) throw new RangeError('a code is drawn from 0 to 999999');
  return String(drawn).padStart(CODE_LENGTH, '0');
}

/** Six digits as typed or pasted, with any spaces around or between them removed; anything else is null. */
export function readCode(typed: unknown): string | null {
  if (typeof typed !== 'string') return null;
  const code = typed.replace(/\s/g, '');
  return /^[0-9]{6}$/.test(code) ? code : null;
}

/** What the server keeps next to the hash of a code. */
export interface CodeRecord {
  expiresAt: number;
  triesLeft: number;
}

export function issueCode(now: number): CodeRecord {
  return { expiresAt: now + CODE_MINUTES * MINUTE, triesLeft: CODE_TRIES };
}

export type CodeVerdict = 'right' | 'wrong' | 'expired' | 'spent';

/**
 * Judges one try. `matches` is whether what was typed is the code, which the
 * server finds by comparing hashes. A record that comes back null is over
 * and must be deleted; a right code is used up by being right.
 */
export function judgeCode(record: CodeRecord, matches: boolean, now: number): { verdict: CodeVerdict; record: CodeRecord | null } {
  if (!(now < record.expiresAt)) return { verdict: 'expired', record: null };
  if (!(record.triesLeft > 0)) return { verdict: 'spent', record: null };
  if (matches) return { verdict: 'right', record: null };
  return { verdict: 'wrong', record: { ...record, triesLeft: record.triesLeft - 1 } };
}

export const SENDS_PER_WINDOW = 3;
export const SEND_WINDOW_MINUTES = 15;

/** Whether another code may be sent to an address, given when codes were sent to it lately. */
export function maySendCode(sentAt: readonly number[], now: number): boolean {
  const since = now - SEND_WINDOW_MINUTES * MINUTE;
  return sentAt.filter((at) => at > since).length < SENDS_PER_WINDOW;
}
