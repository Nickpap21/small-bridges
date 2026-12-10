import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

/**
 * Where a family's own provider key is kept (ADR 0016): encrypted with a key
 * that lives in the server's configuration and never in the database, and
 * tied to the family it belongs to, so that a row copied to another family
 * opens nothing.
 */
export interface Vault {
  seal(familyId: string, key: string): string;
  /** Null when it cannot be opened: it was changed, it belongs to another family, or the server's key is a different one now. */
  open(familyId: string, sealed: string): string | null;
}

const VERSION = 'v1';

export function createVault(secretKey: string): Vault {
  // A key of its own, derived from the server's secret: nothing else is encrypted or signed with it.
  const key = Buffer.from(hkdfSync('sha256', secretKey, 'small-bridges', 'a family’s provider key', 32));
  return {
    seal(familyId, value) {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', key, iv);
      cipher.setAAD(Buffer.from(familyId));
      const body = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
      return [VERSION, iv, cipher.getAuthTag(), body].map((part) => (typeof part === 'string' ? part : part.toString('base64url'))).join('.');
    },
    open(familyId, sealed) {
      const [version, iv, tag, body] = sealed.split('.');
      if (version !== VERSION || !iv || !tag || body === undefined) return null;
      try {
        const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
        decipher.setAAD(Buffer.from(familyId));
        decipher.setAuthTag(Buffer.from(tag, 'base64url'));
        return Buffer.concat([decipher.update(Buffer.from(body, 'base64url')), decipher.final()]).toString('utf8');
      } catch {
        return null;
      }
    },
  };
}
