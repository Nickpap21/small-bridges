import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { codeFrom } from '@small-bridges/domain';

/** What a hash is of. The same value hashes differently for each, so a hash of one kind is never mistaken for another. */
export type SecretKind = 'code' | 'session' | 'device' | 'pairing';

/**
 * Random values and their keyed hashes (ADR 0015). The server stores only
 * hashes of codes and tokens; with the key held outside the database, a copy
 * of the database alone opens nothing.
 */
export interface Secrets {
  hash(kind: SecretKind, value: string): string;
  /** Compares two hashes without telling, by how long it takes, where they differ. */
  same(a: string, b: string): boolean;
  /** A new token nobody could guess. */
  token(): string;
  /** A new six-digit code, every code as likely as any other. */
  code(): string;
}

export const SECRET_KEY_LENGTH = 32;

export function createSecrets(key: string): Secrets {
  if (key.length < SECRET_KEY_LENGTH) throw new Error(`the secret key must be at least ${SECRET_KEY_LENGTH} characters`);
  return {
    hash: (kind, value) => createHmac('sha256', key).update(`${kind}\n${value}`).digest('hex'),
    same(a, b) {
      const left = Buffer.from(a);
      const right = Buffer.from(b);
      return left.length === right.length && timingSafeEqual(left, right);
    },
    token: () => randomBytes(32).toString('base64url'),
    code: () => codeFrom(randomInt(0, 1_000_000)),
  };
}
