import { describe, expect, it } from 'vitest';
import { TOKEN_COLOUR, sanitizeChildSettings } from './child';

const good = {
  name: { article: 'ο', nominative: 'Γιάννης', vocative: 'Γιάννη', genitive: 'Γιάννη' },
  token: 'triangle',
  writingMode: 'trace',
  stageOrder: ['see', 'listen', 'solve', 'write', 'make', 'read', 'play', 'show'],
  sound: 'normal',
  motion: 'calm',
};

describe('a child’s settings', () => {
  it('pass through unchanged when they are valid', () => {
    expect(sanitizeChildSettings(good)).toEqual(good);
  });

  it('give every mark its own colour from the palette', () => {
    expect(TOKEN_COLOUR).toEqual({ triangle: 'green', circle: 'terracotta', square: 'blue' });
  });

  it('fall back to the calm defaults for anything unknown', () => {
    const repaired = sanitizeChildSettings({ ...good, token: 'star', writingMode: 'voice', sound: 'loud', motion: 'wild', stageOrder: ['show', 'see'] });
    expect(repaired).toMatchObject({ token: 'triangle', writingMode: 'trace', sound: 'normal', motion: 'calm' });
    expect(repaired?.stageOrder.at(-1)).toBe('show');
    expect(repaired?.stageOrder).toHaveLength(8);
  });

  it('keep names short and plain, and fill missing forms from the name itself', () => {
    const repaired = sanitizeChildSettings({ ...good, name: { nominative: `  ${'Μ'.repeat(80)}  ` } });
    expect(repaired?.name.nominative).toHaveLength(40);
    expect(repaired?.name.vocative).toBe(repaired?.name.nominative);
    expect(repaired?.name.genitive).toBe(repaired?.name.nominative);
  });

  it('guess the article from the name until the guardian has chosen one', () => {
    expect(sanitizeChildSettings({ ...good, name: { nominative: 'Γιάννης' } })?.name.article).toBe('ο');
    expect(sanitizeChildSettings({ ...good, name: { nominative: 'Μαρία' } })?.name.article).toBe('η');
    expect(sanitizeChildSettings({ ...good, name: { nominative: 'Άρης', article: 'η' } })?.name.article).toBe('η');
    expect(sanitizeChildSettings({ ...good, name: { nominative: 'Μαρία', article: 'το' } })?.name.article).toBe('η');
  });

  it('are refused without a name, or when they are not an object', () => {
    expect(sanitizeChildSettings({ ...good, name: { nominative: '   ' } })).toBeNull();
    expect(sanitizeChildSettings({ ...good, name: 'Γιάννης' })).toBeNull();
    expect(sanitizeChildSettings(null)).toBeNull();
  });
});
