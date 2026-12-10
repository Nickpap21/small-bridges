/**
 * The SHA-256 of a sound file, in hex: the name a voice clip's sound is kept
 * and asked for by (ADR 0017). The server works out the same for what it is
 * sent; neither side takes the other's word for it.
 */
export async function fingerprint(sound: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', sound);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** False where the browser gives no way to fingerprint: a page that was not loaded over TLS. */
export function canFingerprint(): boolean {
  return typeof crypto !== 'undefined' && typeof crypto.subtle?.digest === 'function';
}
