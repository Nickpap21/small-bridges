import { describe, expect, it } from 'vitest';
import { nameWithArticle, parseLessonRow, type LessonRow } from './lesson';

const papi: LessonRow = {
  id: 'papi',
  unit: '1',
  order: '1',
  word: 'παπί',
  article: 'το',
  genitive: 'του παπιού',
  syllables: 'πα-πί',
  goal: 'Διαβάζω «πα» και «πί». Τα ενώνω και γράφω «παπί».',
  new_letters: 'π α ι',
  other_words: 'πίτα, πανί',
  extra_syllable: 'τα',
  extra_letters: 'τ ν',
  read_together: 'Πα πα πα / Πι πι πι',
  pages: '10-11',
  object: 'duck',
};

const options = { objectIds: ['duck', 'pie'] };

function problems(change: Partial<LessonRow>) {
  const result = parseLessonRow({ ...papi, ...change }, options);
  return result.ok ? [] : result.problems.map((p) => `${p.column}: ${p.code}`);
}

describe('a row of the curriculum table', () => {
  it('becomes a lesson, with the letters of each syllable worked out', () => {
    const result = parseLessonRow(papi, options);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.lesson).toEqual({
      id: 'papi',
      unit: 1,
      order: 1,
      word: 'παπί',
      article: 'το',
      genitive: 'του παπιού',
      syllables: ['πα', 'πί'],
      letters: [
        ['π', 'α'],
        ['π', 'ί'],
      ],
      goal: 'Διαβάζω «πα» και «πί». Τα ενώνω και γράφω «παπί».',
      newLetters: ['π', 'α', 'ι'],
      otherWords: ['πίτα', 'πανί'],
      extraSyllable: 'τα',
      extraLetters: ['τ', 'ν'],
      readTogether: ['Πα πα πα', 'Πι πι πι'],
      pages: { from: 10, to: 11 },
      objectId: 'duck',
    });
  });

  it('accepts a single page and an empty page cell', () => {
    const one = parseLessonRow({ ...papi, pages: '12' }, options);
    expect(one.ok && one.lesson.pages).toEqual({ from: 12, to: 12 });
    const none = parseLessonRow({ ...papi, pages: '' }, options);
    expect(none.ok && none.lesson.pages).toBeNull();
  });

  it('takes the genitive with its article, or none at all', () => {
    const none = parseLessonRow({ ...papi, genitive: '' }, options);
    expect(none.ok && none.lesson.genitive).toBeNull();
    const pie = parseLessonRow({ ...papi, genitive: 'της πίτας' }, options);
    expect(pie.ok && pie.lesson.genitive).toBe('της πίτας');
    expect(problems({ genitive: 'παπιού' })).toEqual(['genitive: not-greek']);
    expect(problems({ genitive: 'του <b>' })).toEqual(['genitive: not-greek']);
  });

  it('is refused when the syllables do not spell the word', () => {
    expect(problems({ syllables: 'πα-πι' })).toEqual(['syllables: do-not-spell-word']);
    expect(problems({ syllables: 'πα' })).toEqual(['syllables: do-not-spell-word']);
  });

  it('is refused when the accent is missing or doubled', () => {
    expect(problems({ word: 'παπι', syllables: 'πα-πι' })).toEqual(['word: accent']);
    expect(problems({ word: 'πάπί', syllables: 'πά-πί' })).toEqual(['word: accent']);
  });

  it('is refused when the word is not written in small Greek letters', () => {
    expect(problems({ word: 'papi', syllables: 'pa-pi' })).toContain('word: not-greek');
    expect(problems({ word: 'Παπί', syllables: 'Πα-πί' })).toContain('word: not-greek');
  });

  it('needs exactly two other words, different from the lesson word and from each other', () => {
    expect(problems({ other_words: 'πίτα' })).toEqual(['other_words: need-two']);
    expect(problems({ other_words: 'πίτα, παπί' })).toEqual(['other_words: same-as-word']);
    expect(problems({ other_words: 'πίτα, πίτα' })).toEqual(['other_words: repeated']);
    expect(problems({ other_words: 'πίτα, <b>' })).toEqual(['other_words: not-greek']);
  });

  it('needs an extra syllable that is not one of the word', () => {
    expect(problems({ extra_syllable: 'πα' })).toEqual(['extra_syllable: part-of-word']);
    expect(problems({ extra_syllable: '' })).toEqual(['extra_syllable: missing']);
  });

  it('needs extra letters that are single letters', () => {
    expect(problems({ extra_letters: 'τα ν' })).toEqual(['extra_letters: not-a-letter']);
    expect(problems({ extra_letters: '' })).toEqual(['extra_letters: missing']);
  });

  it('checks the article, the pages, the numbers and the object', () => {
    expect(problems({ article: 'the' })).toEqual(['article: unknown']);
    expect(problems({ pages: '11-10' })).toEqual(['pages: not-a-range']);
    expect(problems({ pages: 'δέκα' })).toEqual(['pages: not-a-range']);
    expect(problems({ unit: '0' })).toEqual(['unit: not-a-number']);
    expect(problems({ object: 'dragon' })).toEqual(['object: not-in-catalogue']);
    expect(problems({ id: 'Παπί!' })).toEqual(['id: bad-id']);
  });

  it('reports every problem of a row at once, and survives junk', () => {
    expect(problems({ article: '', pages: 'x', object: '' }).length).toBe(3);
    expect(parseLessonRow(null, options).ok).toBe(false);
    expect(parseLessonRow('παπί', options).ok).toBe(false);
    expect(parseLessonRow({ ...papi, word: 42 }, options).ok).toBe(false);
  });
});

describe('the name of the lesson object', () => {
  it('starts with the article, capitalised, as at the start of a sentence', () => {
    expect(nameWithArticle({ article: 'το', word: 'παπί' })).toBe('Το παπί');
    expect(nameWithArticle({ article: 'η', word: 'πίτα' })).toBe('Η πίτα');
  });
});
