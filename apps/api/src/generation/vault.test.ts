import { describe, expect, it } from 'vitest';
import { createVault } from './vault';

const SECRET = 'a key for tests, thirty-two characters long';
const FAMILY = '0b0f6f0e-6a55-4a0e-9d0c-0f3a2b1c4d5e';
const OTHER = '7c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f';
const KEY = 'sk-ant-api03-abcdefghijklmnopqrstuvwxyz';

describe('a family’s key at rest', () => {
  const vault = createVault(SECRET);

  it('comes back as it went in', () => {
    expect(vault.open(FAMILY, vault.seal(FAMILY, KEY))).toBe(KEY);
  });

  it('is not readable where it is stored', () => {
    const sealed = vault.seal(FAMILY, KEY);
    expect(sealed).not.toContain(KEY);
    expect(sealed).not.toContain(KEY.slice(-4));
    expect(Buffer.from(sealed.split('.')[3] ?? '', 'base64url').toString('latin1')).not.toContain('sk-ant');
  });

  it('looks different every time, so two families with one key cannot be matched', () => {
    expect(vault.seal(FAMILY, KEY)).not.toBe(vault.seal(FAMILY, KEY));
  });

  it('does not open for another family', () => {
    expect(vault.open(OTHER, vault.seal(FAMILY, KEY))).toBeNull();
  });

  it('does not open with another server key', () => {
    expect(createVault('another key for tests, also long enough').open(FAMILY, vault.seal(FAMILY, KEY))).toBeNull();
  });

  it('does not open once any part of it was changed', () => {
    const parts = vault.seal(FAMILY, KEY).split('.');
    for (let index = 1; index < parts.length; index += 1) {
      const part = parts[index] ?? '';
      const changed = [...parts];
      changed[index] = (part.startsWith('A') ? 'B' : 'A') + part.slice(1);
      expect(vault.open(FAMILY, changed.join('.'))).toBeNull();
    }
  });

  it.each(['', 'v1', 'v1...', 'v2.a.b.c', 'not sealed at all'])('does not open %j', (sealed) => {
    expect(vault.open(FAMILY, sealed)).toBeNull();
  });
});
