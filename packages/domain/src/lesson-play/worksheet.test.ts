import { describe, expect, it } from 'vitest';
import { parseLessonRow, type LessonRow } from '../curriculum/lesson';
import { findChoices } from './find';
import { worksheet } from './worksheet';

const row: LessonRow = {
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

function lesson(change: Partial<LessonRow> = {}) {
  const parsed = parseLessonRow({ ...row, ...change }, { objectIds: ['duck'] });
  if (!parsed.ok) throw new Error('test lesson is invalid');
  return parsed.lesson;
}

describe('the worksheet of a lesson', () => {
  it('has the lesson’s word to write over, its syllables to join and its word to find among the same other words', () => {
    const sheet = worksheet(lesson());
    expect(sheet.word).toBe('παπί');
    expect(sheet.syllables).toEqual(['πα', 'πί']);
    expect([...sheet.choices].sort()).toEqual(['πίτα', 'πανί', 'παπί'].sort());
  });

  it('gives a short word twice to write over, and a long one once so that it fits the line', () => {
    expect(worksheet(lesson()).trace).toEqual(['παπί', 'παπί']);
    expect(worksheet(lesson({ id: 'patata', word: 'πατάτα', syllables: 'πα-τά-τα', extra_syllable: 'πι' })).trace).toEqual(['πατάτα']);
  });

  it('is the same sheet every time it is printed', () => {
    expect(worksheet(lesson())).toEqual(worksheet(lesson()));
  });

  it('does not put the words in the order the screen had them, when another order exists', () => {
    const orders = ['papi', 'pita', 'patata', 'topi', 'ela'].map((id) => {
      const one = lesson({ id });
      return worksheet(one).choices.join() === findChoices(one).join();
    });
    expect(orders).toContain(false);
  });

  it('is made of the lesson only: nothing of the child and nothing of the picture is in it', () => {
    expect(Object.keys(worksheet(lesson())).sort()).toEqual(['choices', 'syllables', 'trace', 'word']);
  });
});
