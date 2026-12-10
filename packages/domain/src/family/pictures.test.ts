import { describe, expect, it } from 'vitest';
import { GENERATION_WINDOW_HOURS, generationsLeft, keyEnding, readKeyProvider, readProviderKey } from './pictures';

const HOUR = 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 10, 9, 0);

describe('how many pictures a family may still ask for', () => {
  it('is the whole allowance when none was made', () => {
    expect(generationsLeft([], NOW, 20)).toEqual({ left: 20, nextAt: null });
  });

  it('counts only what was made in the last day', () => {
    const made = [NOW - 25 * HOUR, NOW - 23 * HOUR, NOW - HOUR];
    expect(generationsLeft(made, NOW, 20)).toEqual({ left: 18, nextAt: null });
  });

  it('says when the next one frees up once the allowance is used', () => {
    const made = [NOW - 5 * HOUR, NOW - 3 * HOUR, NOW - HOUR];
    expect(generationsLeft(made, NOW, 3)).toEqual({ left: 0, nextAt: NOW - 5 * HOUR + GENERATION_WINDOW_HOURS * HOUR });
    expect(generationsLeft(made, NOW, 2)).toEqual({ left: 0, nextAt: NOW - 3 * HOUR + GENERATION_WINDOW_HOURS * HOUR });
  });

  it('frees one exactly a day after it was made', () => {
    const dayAgo = NOW - GENERATION_WINDOW_HOURS * HOUR;
    expect(generationsLeft([dayAgo], NOW, 1)).toEqual({ left: 1, nextAt: null });
    expect(generationsLeft([dayAgo + 1], NOW, 1).left).toBe(0);
  });

  it('gives nothing when the allowance is nothing or nonsense', () => {
    expect(generationsLeft([], NOW, 0).left).toBe(0);
    expect(generationsLeft([], NOW, -3).left).toBe(0);
    expect(generationsLeft([], NOW, Number.NaN).left).toBe(0);
  });
});

describe('a family’s own key', () => {
  it('is for one of the providers the app knows', () => {
    expect(readKeyProvider('anthropic')).toBe('anthropic');
    expect(readKeyProvider('openai')).toBe('openai');
    expect(readKeyProvider('google')).toBe('google');
    expect(readKeyProvider('compatible')).toBeNull();
    expect(readKeyProvider('https://example.com')).toBeNull();
    expect(readKeyProvider(undefined)).toBeNull();
  });

  it('is read as typed or pasted, without the space around it', () => {
    expect(readProviderKey('  sk-ant-api03-abcdefghijklmnopqrstuvwxyz \n')).toBe('sk-ant-api03-abcdefghijklmnopqrstuvwxyz');
  });

  it.each([
    ['too short to be a key', 'sk-123'],
    ['longer than any key', 'k'.repeat(301)],
    ['with a space inside', 'sk-ant abcdefghijklmnopqrstuvwxyz'],
    ['with a line break inside', 'sk-ant-abcdefghij\r\nX-Other: klmnopqrstuvwxyz'],
    ['with letters that are not plain', 'sk-ant-κλειδί-abcdefghijklmnopqrstuv'],
    ['not text', 1234567890],
  ])('is not read when it is %s', (_, typed) => {
    expect(readProviderKey(typed)).toBeNull();
  });

  it('is shown only by its last four characters', () => {
    expect(keyEnding('sk-ant-api03-abcdefghijklmnopqrstuvwxyz')).toBe('wxyz');
  });
});
