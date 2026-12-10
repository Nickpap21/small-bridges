import { describe, expect, it } from 'vitest';
import { parseLessonRow } from '../curriculum/lesson';
import { STAGES } from '../curriculum/stages';
import { placeTile, trayTiles } from './arrange';
import { chooseWord } from './find';
import { SOLVE_STEPS, solveStepSolved, stageFinished, startProgress, writeFinished } from './progress';

const parsed = parseLessonRow(
  {
    id: 'papi',
    unit: '1',
    order: '1',
    word: 'παπί',
    article: 'το',
    syllables: 'πα-πί',
    goal: 'Διαβάζω «πα» και «πί».',
    new_letters: 'π α ι',
    other_words: 'πίτα, πανί',
    extra_syllable: 'τα',
    extra_letters: 'τ ν',
    read_together: '',
    pages: '',
    object: 'duck',
  },
  { objectIds: ['duck'] },
);
if (!parsed.ok) throw new Error('test lesson is invalid');
const lesson = parsed.lesson;

describe('progress through a lesson', () => {
  it('starts with nothing finished in the stages that have exercises', () => {
    const progress = startProgress(lesson, 'trace');
    expect(STAGES.filter((stage) => !stageFinished(stage, progress, lesson))).toEqual(['see', 'listen', 'solve', 'write']);
  });

  it('gives Λύνω one distractor syllable, and one distractor letter; writing with cards gets both', () => {
    const progress = startProgress(lesson, 'cards');
    expect(progress.solve.join.tiles.map((t) => t.text).sort()).toEqual(['πί', 'πα', 'τα'].sort());
    expect(progress.solve.letters.tiles.map((t) => t.text).sort()).toEqual(['ί', 'α', 'π', 'π', 'τ'].sort());
    expect(progress.write.mode === 'cards' && progress.write.cards.tiles.map((t) => t.text).sort()).toEqual(['ί', 'α', 'ν', 'π', 'π', 'τ'].sort());
  });

  it('finishes Λύνω only when all three steps are solved', () => {
    let { solve } = startProgress(lesson, 'trace');
    solve = { ...solve, find: chooseWord(solve.find, 'παπί', lesson).state };
    expect(SOLVE_STEPS.map((step) => solveStepSolved(step, solve))).toEqual([true, false, false]);
    for (const step of ['join', 'letters'] as const) {
      for (const text of solve[step].targets) {
        const tile = trayTiles(solve[step]).find((t) => t.text === text);
        solve = { ...solve, [step]: placeTile(solve[step], tile?.id ?? '').arrangement };
      }
    }
    expect(SOLVE_STEPS.map((step) => solveStepSolved(step, solve))).toEqual([true, true, true]);
    expect(stageFinished('solve', { ...startProgress(lesson, 'trace'), solve }, lesson)).toBe(true);
  });

  it('finishes writing with a finger when every letter has been written', () => {
    const progress = startProgress(lesson, 'trace');
    expect(progress.write).toEqual({ mode: 'trace', written: [false, false, false, false] });
    expect(writeFinished({ mode: 'trace', written: [true, true, true, false] })).toBe(false);
    expect(writeFinished({ mode: 'trace', written: [true, true, true, true] })).toBe(true);
  });

  it('uses cards for the keyboard mode until the keyboard has a screen', () => {
    expect(startProgress(lesson, 'keyboard').write.mode).toBe('cards');
  });

  it('uses cards instead of a finger for a word with a letter that has no drawing yet', () => {
    const word = { ...lesson, word: 'ζώο', syllables: ['ζώ', 'ο'], letters: [['ζ', 'ώ'], ['ο']] };
    expect(startProgress(word, 'trace').write.mode).toBe('cards');
  });

  it('keeps no score: nothing in it counts tries or measures time', () => {
    const keys = JSON.stringify(startProgress(lesson, 'cards')).match(/"[a-zA-Z]+":/g) ?? [];
    for (const key of keys) expect(key).not.toMatch(/count|score|tries|attempt|wrong|time|duration|streak|points/i);
  });
});
