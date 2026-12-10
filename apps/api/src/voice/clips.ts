import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from 'node:crypto';
import type { ObjectStore } from './objects';

/**
 * A family's recorded voice, as sound files (ADR 0017). A file is kept under
 * its family and its own fingerprint, and it is encrypted before it leaves
 * the server for the object store, with a key the store never sees: a copy
 * of the bucket alone is noise.
 */
export interface Clips {
  /** The SHA-256 of a sound file, in hex: the name it is kept and asked for by. */
  fingerprint(sound: Uint8Array): string;
  keep(familyId: string, clip: string, sound: Uint8Array): Promise<void>;
  /** Null when there is no such file, or when what the store gave back is not what was put there. */
  read(familyId: string, clip: string): Promise<Uint8Array | null>;
  forget(familyId: string, clip: string): Promise<void>;
}

const IV = 12;
const TAG = 16;

export function createClips(objects: ObjectStore, secretKey: string): Clips {
  // A key of its own, derived from the server's secret: nothing else is encrypted with it.
  const key = Buffer.from(hkdfSync('sha256', secretKey, 'small-bridges', 'a family’s voice clips', 32));
  const name = (familyId: string, clip: string) => `voice/${familyId}/${clip}`;
  const fingerprint = (sound: Uint8Array) => createHash('sha256').update(sound).digest('hex');
  return {
    fingerprint,
    async keep(familyId, clip, sound) {
      const iv = randomBytes(IV);
      const cipher = createCipheriv('aes-256-gcm', key, iv);
      // Tied to its place: a file moved under another family or another name opens nothing.
      cipher.setAAD(Buffer.from(name(familyId, clip)));
      const body = Buffer.concat([cipher.update(sound), cipher.final()]);
      await objects.put(name(familyId, clip), Buffer.concat([iv, cipher.getAuthTag(), body]));
    },
    async read(familyId, clip) {
      const kept = await objects.get(name(familyId, clip));
      if (!kept || kept.length <= IV + TAG) return null;
      try {
        const decipher = createDecipheriv('aes-256-gcm', key, kept.subarray(0, IV));
        decipher.setAAD(Buffer.from(name(familyId, clip)));
        decipher.setAuthTag(kept.subarray(IV, IV + TAG));
        const sound = new Uint8Array(Buffer.concat([decipher.update(kept.subarray(IV + TAG)), decipher.final()]));
        return fingerprint(sound) === clip ? sound : null;
      } catch {
        return null;
      }
    },
    forget: (familyId, clip) => objects.remove(name(familyId, clip)),
  };
}
