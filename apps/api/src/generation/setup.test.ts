import { describe, expect, it } from 'vitest';
import { DAILY_CEILING, picturesFrom } from './setup';
import { createVault } from './vault';

const vault = createVault('a key for tests, thirty-two characters long');

describe('how a server is set up to make pictures', () => {
  it('makes none on the owner’s account until a provider is named, and still takes a family’s key', () => {
    const pictures = picturesFrom({}, vault);
    expect(pictures.owner).toBeNull();
    expect(pictures.service).toBeNull();
    expect(pictures.providers).toEqual(['anthropic', 'openai', 'google']);
    expect(pictures.dailyCap).toBe(20);
    expect(pictures.dailyCeiling).toBe(DAILY_CEILING);
  });

  it.each(['anthropic', 'openai', 'google'])('needs a key for %s', (provider) => {
    expect(() => picturesFrom({ AI_PROVIDER: provider }, vault)).toThrow('AI_API_KEY is not set');
    expect(picturesFrom({ AI_PROVIDER: provider, AI_API_KEY: 'k' }, vault)).toMatchObject({ service: provider });
    expect(picturesFrom({ AI_PROVIDER: provider, AI_API_KEY: 'k' }, vault).owner).not.toBeNull();
  });

  it('needs an address and a model for a compatible server, and no key', () => {
    expect(() => picturesFrom({ AI_PROVIDER: 'compatible', AI_BASE_URL: 'https://models.example.eu/v1' }, vault)).toThrow('AI_MODEL');
    expect(() => picturesFrom({ AI_PROVIDER: 'compatible', AI_MODEL: 'm' }, vault)).toThrow('AI_BASE_URL');
    expect(() => picturesFrom({ AI_PROVIDER: 'compatible', AI_MODEL: 'm', AI_BASE_URL: 'ftp://models.example.eu' }, vault)).toThrow('AI_BASE_URL');
    expect(() => picturesFrom({ AI_PROVIDER: 'compatible', AI_MODEL: 'm', AI_BASE_URL: 'https://user:pass@models.example.eu' }, vault)).toThrow('AI_BASE_URL');
    expect(picturesFrom({ AI_PROVIDER: 'compatible', AI_MODEL: 'm', AI_BASE_URL: 'https://models.example.eu/v1' }, vault).owner).not.toBeNull();
  });

  it('does not start with a provider it does not know', () => {
    expect(() => picturesFrom({ AI_PROVIDER: 'someone', AI_API_KEY: 'k' }, vault)).toThrow('AI_PROVIDER');
  });

  it('never repeats a key in what it says is wrong', () => {
    for (const settings of [
      { AI_PROVIDER: 'someone', AI_API_KEY: 'the-secret-key' },
      { AI_PROVIDER: 'compatible', AI_API_KEY: 'the-secret-key' },
      { AI_PROVIDER: 'anthropic', AI_API_KEY: 'the-secret-key', AI_DAILY_CAP: 'many' },
    ]) {
      expect(() => picturesFrom(settings, vault)).toThrow(expect.not.stringContaining('the-secret-key'));
    }
  });

  it('takes the owner’s numbers', () => {
    const pictures = picturesFrom({ AI_PROVIDER: 'fake', AI_DAILY_CAP: '5', AI_DAILY_CEILING: '40' }, vault);
    expect(pictures.dailyCap).toBe(5);
    expect(pictures.dailyCeiling).toBe(40);
    expect(() => picturesFrom({ AI_DAILY_CAP: '-1' }, vault)).toThrow('AI_DAILY_CAP');
    expect(() => picturesFrom({ AI_DAILY_CEILING: '1e9' }, vault)).toThrow('AI_DAILY_CEILING');
  });

  it('lets the owner choose whose keys families may bring, or none', () => {
    expect(picturesFrom({ AI_OWN_KEYS: 'anthropic, google' }, vault).providers).toEqual(['anthropic', 'google']);
    expect(picturesFrom({ AI_OWN_KEYS: '' }, vault).providers).toEqual([]);
    expect(picturesFrom({ AI_OWN_KEYS: 'none' }, vault).providers).toEqual([]);
    expect(() => picturesFrom({ AI_OWN_KEYS: 'compatible' }, vault)).toThrow('AI_OWN_KEYS');
  });
});
