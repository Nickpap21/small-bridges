import { describe, expect, it } from 'vitest';
import { parseLessonRow, type CurriculumLesson } from '../curriculum/lesson';
import { arrangementSolved, createArrangement, placeTile, trayTiles } from './arrange';
import { chooseWord, findChoices, findStart } from './find';
import { hear, listenFinished, listenPieces, listenStart } from './listen';
import { seeFinished, seeStart, touchPicture } from './see';
import { tracedLetters, type Point } from './trace';

function lessonFrom(change: Record<string, string> = {}): CurriculumLesson {
  const result = parseLessonRow(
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
      read_together: 'Πα πα πα / Πι πι πι',
      pages: '10-11',
      object: 'duck',
      ...change,
    },
    { objectIds: ['duck'] },
  );
  if (!result.ok) throw new Error('test lesson is invalid');
  return result.lesson;
}

const lesson = lessonFrom();
const things = ['σύννεφο', 'ομπρέλα', 'παπί'];

describe('Βλέπω: touch and hear', () => {
  it('says the word of whatever is touched and remembers it as the last one', () => {
    const { state, say } = touchPicture(seeStart, 'ομπρέλα', things);
    expect(say).toEqual([{ kind: 'word', text: 'ομπρέλα' }]);
    expect(state.last).toBe('ομπρέλα');
  });

  it('is finished once the lesson object has been touched, whatever else was', () => {
    let state = touchPicture(seeStart, 'σύννεφο', things).state;
    expect(seeFinished(state, lesson)).toBe(false);
    state = touchPicture(state, 'παπί', things).state;
    expect(seeFinished(state, lesson)).toBe(true);
    state = touchPicture(state, 'ομπρέλα', things).state;
    expect(seeFinished(state, lesson)).toBe(true);
  });

  it('says a thing again when it is touched again, without counting', () => {
    const once = touchPicture(seeStart, 'ομπρέλα', things);
    const twice = touchPicture(once.state, 'ομπρέλα', things);
    expect(twice.say).toEqual(once.say);
    expect(twice.state).toEqual(once.state);
  });

  it('ignores a word that is not in the picture', () => {
    const { state, say } = touchPicture(seeStart, 'δράκος', things);
    expect(state).toBe(seeStart);
    expect(say).toEqual([]);
  });
});

describe('Ακούω: letters, syllables, word', () => {
  it('lays out the letters of each syllable, the syllables, and the word', () => {
    expect(listenPieces(lesson).map((p) => `${p.kind}:${p.text}`)).toEqual([
      'letter:π',
      'letter:α',
      'letter:π',
      'letter:ί',
      'syllable:πα',
      'syllable:πί',
      'word:παπί',
    ]);
    expect(new Set(listenPieces(lesson).map((p) => p.id)).size).toBe(7);
  });

  it('says the piece that is touched and lights it', () => {
    const piece = listenPieces(lesson).find((p) => p.text === 'πα');
    const { state, say } = hear(listenStart, piece?.id ?? '', lesson);
    expect(say).toEqual([{ kind: 'syllable', text: 'πα' }]);
    expect(state.last).toBe(piece?.id);
  });

  it('is finished when every syllable and the word have been heard; letters are optional', () => {
    let state = listenStart;
    for (const piece of listenPieces(lesson).filter((p) => p.kind === 'syllable')) state = hear(state, piece.id, lesson).state;
    expect(listenFinished(state, lesson)).toBe(false);
    state = hear(state, 'word', lesson).state;
    expect(listenFinished(state, lesson)).toBe(true);
  });

  it('hears a piece again without changing anything but which one is lit', () => {
    const first = hear(listenStart, 'word', lesson).state;
    const again = hear(first, 'word', lesson);
    expect(again.state).toEqual(first);
    expect(again.say).toEqual([{ kind: 'word', text: 'παπί' }]);
    expect(hear(listenStart, 'nonsense', lesson)).toEqual({ state: listenStart, say: [] });
  });
});

describe('Λύνω 1: find the word', () => {
  it('offers the word and the two other words, in an order that is always the same for a lesson', () => {
    const choices = findChoices(lesson);
    expect([...choices].sort()).toEqual(['πίτα', 'παπί', 'πανί'].sort());
    expect(findChoices(lesson)).toEqual(choices);
  });

  it('does not always put the right word in the same place', () => {
    const places = new Set(
      ['papi', 'pita', 'patata', 'topi', 'ela', 'pani', 'pame', 'mama'].map((id) => findChoices({ ...lesson, id }).indexOf('παπί')),
    );
    expect(places.size).toBeGreaterThan(1);
  });

  it('a wrong card sinks and the app says that word; nothing else changes', () => {
    const { state, say } = chooseWord(findStart, 'πίτα', lesson);
    expect(state).toEqual({ found: false, sunk: ['πίτα'] });
    expect(say).toEqual([{ kind: 'word', text: 'πίτα' }]);
  });

  it('a wrong card chosen again says the word again and records nothing more', () => {
    const once = chooseWord(findStart, 'πίτα', lesson);
    const twice = chooseWord(once.state, 'πίτα', lesson);
    expect(twice.state).toEqual(once.state);
    expect(twice.say).toEqual(once.say);
  });

  it('the right card is found and said, also after wrong ones', () => {
    const wrong = chooseWord(findStart, 'πανί', lesson).state;
    const { state, say } = chooseWord(wrong, 'παπί', lesson);
    expect(state.found).toBe(true);
    expect(say).toEqual([{ kind: 'word', text: 'παπί' }]);
  });

  it('after the word is found, cards still speak but no card sinks', () => {
    const found = chooseWord(findStart, 'παπί', lesson).state;
    const after = chooseWord(found, 'πίτα', lesson);
    expect(after.state).toEqual(found);
    expect(after.say).toEqual([{ kind: 'word', text: 'πίτα' }]);
    expect(chooseWord(found, 'δράκος', lesson)).toEqual({ state: found, say: [] });
  });
});

describe('Λύνω 2 and 3, Γράφω with cards: put the pieces in order', () => {
  const start = createArrangement('syllable', ['πα', 'πί'], ['τα'], 'papi:join');
  const tile = (text: string, nth = 0) => trayTiles(start).filter((t) => t.text === text)[nth]?.id ?? '';

  it('starts with every piece in the tray, mixed, and the slots empty', () => {
    expect(trayTiles(start).map((t) => t.text).sort()).toEqual(['πί', 'πα', 'τα'].sort());
    expect(trayTiles(start).map((t) => t.text)).not.toEqual(['πα', 'πί', 'τα']);
    expect(start.slots).toEqual([null, null]);
    expect(createArrangement('syllable', ['πα', 'πί'], ['τα'], 'papi:join')).toEqual(start);
  });

  it('a tapped piece goes to its own place and is said', () => {
    const { arrangement, say } = placeTile(start, tile('πί'));
    expect(arrangement.slots).toEqual([null, tile('πί')]);
    expect(trayTiles(arrangement).map((t) => t.text).sort()).toEqual(['πα', 'τα'].sort());
    expect(say).toEqual([{ kind: 'syllable', text: 'πί' }]);
  });

  it('a piece that does not belong sinks back and is said', () => {
    const { arrangement, say } = placeTile(start, tile('τα'));
    expect(arrangement.slots).toEqual([null, null]);
    expect(arrangement.sunk).toEqual([tile('τα')]);
    expect(say).toEqual([{ kind: 'syllable', text: 'τα' }]);
    expect(placeTile(arrangement, tile('τα')).arrangement).toEqual(arrangement);
  });

  it('a piece dropped on the wrong place sinks back, and can still be placed afterwards', () => {
    const wrong = placeTile(start, tile('πί'), 0);
    expect(wrong.arrangement.slots).toEqual([null, null]);
    expect(wrong.arrangement.sunk).toEqual([tile('πί')]);
    expect(wrong.say).toEqual([{ kind: 'syllable', text: 'πί' }]);
    const right = placeTile(wrong.arrangement, tile('πί'), 1);
    expect(right.arrangement.slots).toEqual([null, tile('πί')]);
    expect(right.arrangement.sunk).toEqual([]);
  });

  it('is solved when every place is filled, and then says the whole word', () => {
    const one = placeTile(start, tile('πα')).arrangement;
    expect(arrangementSolved(one)).toBe(false);
    const { arrangement, say } = placeTile(one, tile('πί'));
    expect(arrangementSolved(arrangement)).toBe(true);
    expect(say).toEqual([
      { kind: 'syllable', text: 'πί' },
      { kind: 'word', text: 'παπί' },
    ]);
  });

  it('changes nothing once solved, for a piece already placed, a full place, or an unknown piece', () => {
    const one = placeTile(start, tile('πα')).arrangement;
    expect(placeTile(one, tile('πα'))).toEqual({ arrangement: one, say: [] });
    expect(placeTile(one, 'nonsense')).toEqual({ arrangement: one, say: [] });
    expect(placeTile(one, tile('πί'), 7)).toEqual({ arrangement: one, say: [] });
    const solved = placeTile(one, tile('πί')).arrangement;
    expect(placeTile(solved, tile('τα'))).toEqual({ arrangement: solved, say: [] });
  });

  it('handles a word with the same letter twice: each card takes the first free place for its letter', () => {
    const letters = createArrangement('letter', ['π', 'α', 'π', 'ί'], ['τ'], 'papi:letters');
    const id = (text: string, nth = 0) => trayTiles(letters).filter((t) => t.text === text)[nth]?.id ?? '';
    const first = placeTile(letters, id('π', 1)).arrangement;
    expect(first.slots).toEqual([id('π', 1), null, null, null]);
    const second = placeTile(first, id('π', 0)).arrangement;
    expect(second.slots).toEqual([id('π', 1), null, id('π', 0), null]);
    const done = placeTile(placeTile(second, id('α')).arrangement, id('ί'));
    expect(arrangementSolved(done.arrangement)).toBe(true);
    expect(done.say.at(-1)).toEqual({ kind: 'word', text: 'παπί' });
  });
});

describe('Γράφω with a finger', () => {
  const line = (x0: number, x1: number, y: number): Point[] => Array.from({ length: 21 }, (_, i) => ({ x: x0 + ((x1 - x0) * i) / 20, y }));
  const guides = [line(0, 100, 0), line(200, 300, 0)];

  it('counts a letter as written when the finger has gone over most of it', () => {
    expect(tracedLetters(guides, line(0, 100, 4), 12)).toEqual([true, false]);
    expect(tracedLetters(guides, [...line(0, 100, -5), ...line(200, 300, 6)], 12)).toEqual([true, true]);
  });

  it('does not count a letter that was only started', () => {
    expect(tracedLetters(guides, line(0, 40, 0), 12)).toEqual([false, false]);
  });

  it('does not count scribbling: most of the line has to be on the letters', () => {
    const scribble = [...line(0, 300, 0), ...line(0, 300, 60), ...line(0, 300, 120), ...line(0, 300, -60), ...line(0, 300, 180)];
    expect(tracedLetters(guides, scribble, 12)).toEqual([false, false]);
  });

  it('has nothing written before the first line', () => {
    expect(tracedLetters(guides, [], 12)).toEqual([false, false]);
  });
});
