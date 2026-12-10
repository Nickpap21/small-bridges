/**
 * The family's side of AI-made pictures: how many it may ask for, and the
 * key it may bring instead (ADR 0016). Counting, storing and encrypting
 * belong to the server; the rules are here.
 */

const HOUR = 60 * 60 * 1000;

/** The allowance is counted over the last day, not from midnight: there is no hour at which everyone asks at once. */
export const GENERATION_WINDOW_HOURS = 24;

/** How many pictures a family may ask for in a day on the owner's key, unless the owner sets another number. */
export const GENERATION_DAILY_CAP = 20;

export interface Allowance {
  left: number;
  /** When the next one frees up, in milliseconds; null while some are left. */
  nextAt: number | null;
}

/** `made` holds the times, in milliseconds, of the pictures this family asked for. */
export function generationsLeft(made: readonly number[], now: number, cap: number): Allowance {
  const allowed = Number.isFinite(cap) ? Math.max(0, Math.floor(cap)) : 0;
  const window = GENERATION_WINDOW_HOURS * HOUR;
  const recent = made.filter((at) => at > now - window && at <= now).sort((a, b) => a - b);
  const left = Math.max(0, allowed - recent.length);
  if (left > 0 || allowed === 0) return { left, nextAt: null };
  // The one that has to age out before there is room again.
  const oldestCounted = recent[recent.length - allowed];
  return { left: 0, nextAt: oldestCounted === undefined ? null : oldestCounted + window };
}

/**
 * Whose key a family may bring. Each is reached at its own fixed address;
 * a family never gives the server an address to call.
 */
export const KEY_PROVIDERS = ['anthropic', 'openai', 'google'] as const;
export type KeyProvider = (typeof KEY_PROVIDERS)[number];

export function readKeyProvider(raw: unknown): KeyProvider | null {
  return typeof raw === 'string' && (KEY_PROVIDERS as readonly string[]).includes(raw) ? (raw as KeyProvider) : null;
}

export const PROVIDER_KEY_LENGTH = { min: 20, max: 300 } as const;

/** A key as typed or pasted: plain characters on one line, nothing that could add a header to a request. */
export function readProviderKey(typed: unknown): string | null {
  if (typeof typed !== 'string') return null;
  const key = typed.trim();
  if (key.length < PROVIDER_KEY_LENGTH.min || key.length > PROVIDER_KEY_LENGTH.max) return null;
  return /^[A-Za-z0-9._~+/=-]+$/.test(key) ? key : null;
}

/** All that is ever shown of a key again. */
export function keyEnding(key: string): string {
  return key.slice(-4);
}
