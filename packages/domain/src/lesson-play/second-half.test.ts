import { describe, expect, it } from 'vitest';
import { parseLessonRow, type CurriculumLesson } from '../curriculum/lesson';
import { sanitizeLessonObject } from '../curriculum/lesson-object';
import { colouringPots } from '../curriculum/palette';
import { sanitizeScene, type Scene } from '../lesson-preparation/scene';
import { hidingPlace, playStart, seek } from './hide';
import {
  BACKGROUND,
  PUZZLE_GRID,
  clearColouring,
  colouringRegions,
  colouringStart,
  createPuzzle,
  makeFinished,
  makeStart,
  paint,
  pickPot,
  placePiece,
  puzzleSolved,
  songLines,
  trayPieces,
} from './make';
import { lineRead, pageHeard, readFinished, readLines, readStepDone, readTurn, startReading } from './read';

function lessonFrom(change: Record<string, string> = {}): CurriculumLesson {
  const result = parseLessonRow(
    {
      id: 'papi',
      unit: '1',
      order: '1',
      word: 'παπί',
      article: 'το',
      genitive: 'του παπιού',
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

const duck = sanitizeLessonObject({ id: 'duck', viewBox: [-6, 6, 136, 100], shapes: [{ t: 'ellipse', cx: 52, cy: 68, rx: 40, ry: 24, fill: 'yellow' }] });
if (!duck.ok) throw new Error('test object is invalid');
const object = duck.object;

/** The picture of the first lesson: hill, lake, cloud, rain, umbrella. */
const RAW_SCENE = {
  background: 'sky',
  objects: [
    { word: null, shapes: [{ t: 'circle', cx: 140, cy: 524, r: 300, fill: 'sage' }] },
    {
      word: null,
      shapes: [
        { t: 'ellipse', cx: 452, cy: 412, rx: 300, ry: 72, fill: 'blue' },
        { t: 'rect', x: 220, y: 428, w: 68, h: 10, rx: 5, fill: 'mist' },
      ],
    },
    { word: 'σύννεφο', shapes: [{ t: 'path', d: 'M500 152H668a40 40 0 0 0 8-78a60 60 0 0 0-112-20a48 48 0 0 0-64 98z', fill: 'paper' }] },
    { word: null, shapes: [{ t: 'path', d: 'M514.8 182.8L505.2 209.2M566.8 190.8L557.2 217.2', stroke: 'blue', sw: 12 }] },
    {
      word: 'ομπρέλα',
      shapes: [
        { t: 'rect', x: 396, y: 260, w: 8, h: 84, rx: 4, fill: 'ink' },
        { t: 'path', d: 'M300 264a100 100 0 0 1 200 0z', fill: 'terracotta' },
        { t: 'circle', cx: 400, cy: 262, r: 4, fill: 'ink' },
      ],
    },
  ],
  lessonObject: { x: 310.2, y: 265.8, w: 223 },
};

function sceneFrom(raw: unknown): Scene {
  const result = sanitizeScene(raw, { targetWord: 'παπί', objectAspect: object.aspect });
  if (!result.ok) throw new Error('test scene is invalid');
  return result.scene;
}

const scene = sceneFrom(RAW_SCENE);

describe('Φτιάχνω: colouring', () => {
  it('offers the background and every shape that has an inside; lines, dots and thin sticks are not coloured', () => {
    expect(colouringRegions(scene)).toEqual([BACKGROUND, '0-0', '1-0', '2-0', '4-1']);
  });

  it('starts with the first pot in hand and nothing coloured', () => {
    expect(colouringStart).toEqual({ pot: colouringPots[0], fills: {} });
  });

  it('colours a region with the pot in hand, and again with another', () => {
    let state = paint(colouringStart, '2-0', scene);
    expect(state.fills).toEqual({ '2-0': 'yellow' });
    state = paint(pickPot(state, 'blue'), '2-0', scene);
    expect(state.fills).toEqual({ '2-0': 'blue' });
    expect(paint(state, BACKGROUND, scene).fills).toEqual({ '2-0': 'blue', [BACKGROUND]: 'blue' });
  });

  it('changes nothing for a region that is not in the picture, or a colour that is not a pot', () => {
    expect(paint(colouringStart, '9-9', scene)).toBe(colouringStart);
    expect(paint(colouringStart, '3-0', scene)).toBe(colouringStart);
    expect(pickPot(colouringStart, 'ink')).toBe(colouringStart);
    expect(pickPot(colouringStart, 'yellow')).toBe(colouringStart);
    const once = paint(colouringStart, '0-0', scene);
    expect(paint(once, '0-0', scene)).toBe(once);
  });

  it('wipes the colours and keeps the pot', () => {
    const coloured = paint(pickPot(colouringStart, 'sage'), '0-0', scene);
    expect(clearColouring(coloured)).toEqual({ pot: 'sage', fills: {} });
    expect(clearColouring(colouringStart)).toBe(colouringStart);
  });
});

describe('Φτιάχνω: puzzle', () => {
  const start = createPuzzle('papi');
  const pieces = PUZZLE_GRID.columns * PUZZLE_GRID.rows;

  it('lays every piece in the tray, mixed the same way each time', () => {
    expect([...trayPieces(start)].sort()).toEqual([0, 1, 2, 3, 4, 5]);
    expect(trayPieces(start)).not.toEqual([0, 1, 2, 3, 4, 5]);
    expect(createPuzzle('papi')).toEqual(start);
    expect(pieces).toBe(6);
  });

  it('puts a tapped piece in its own place', () => {
    const { state, say } = placePiece(start, 4, undefined, lesson);
    expect(state.placed).toEqual([4]);
    expect(trayPieces(state)).not.toContain(4);
    expect(say).toEqual([]);
  });

  it('lets a piece that was carried to the wrong place lie back in the tray, and nothing else', () => {
    const { state, say } = placePiece(start, 4, 1, lesson);
    expect(state.placed).toEqual([]);
    expect(state.sunk).toEqual([4]);
    expect(say).toEqual([]);
    expect(trayPieces(state)).toEqual(trayPieces(start));
    const again = placePiece(state, 4, 4, lesson);
    expect(again.state.placed).toEqual([4]);
    expect(again.state.sunk).toEqual([]);
  });

  it('ignores a piece that is already in place, or is no piece at all', () => {
    const { state } = placePiece(start, 2, 2, lesson);
    expect(placePiece(state, 2, 2, lesson).state).toBe(state);
    expect(placePiece(state, 7, undefined, lesson).state).toBe(state);
    expect(placePiece(state, 1.5, undefined, lesson).state).toBe(state);
  });

  it('says the word when the last piece is in', () => {
    let state = start;
    let said: unknown[] = [];
    for (let piece = 0; piece < pieces; piece++) {
      expect(puzzleSolved(state)).toBe(false);
      ({ state, say: said } = placePiece(state, piece, piece, lesson));
    }
    expect(puzzleSolved(state)).toBe(true);
    expect(said).toEqual([{ kind: 'word', text: 'παπί' }]);
    expect(trayPieces(state)).toEqual([]);
  });
});

describe('Φτιάχνω: song', () => {
  it('chants each syllable three times and hands over to the next, then the whole word', () => {
    const texts = songLines(lesson).map((line) => line.map((beat) => beat.text));
    expect(texts).toEqual([
      ['πα', 'πα', 'πα', 'πί'],
      ['πί', 'πί', 'πί', 'πα'],
      ['πα', 'πί', 'παπί'],
    ]);
    expect(songLines(lesson).at(-1)?.at(-1)).toEqual({ kind: 'word', text: 'παπί' });
  });

  it('works for a word of three syllables and of one', () => {
    const potato = lessonFrom({ word: 'πατάτα', syllables: 'πα-τά-τα', extra_syllable: 'πι', genitive: 'της πατάτας' });
    expect(songLines(potato).map((line) => line.map((beat) => beat.text).join(' '))).toEqual(['πα πα πα τά', 'τά τά τά τα', 'τα τα τα πα', 'πα τά τα πατάτα']);
    const light = lessonFrom({ word: 'φως', syllables: 'φως', extra_syllable: 'πα', genitive: '' });
    expect(songLines(light).map((line) => line.map((beat) => beat.text).join(' '))).toEqual(['φως φως φως', 'φως']);
  });
});

describe('Φτιάχνω: when it is finished', () => {
  it('is finished once the child has made anything at all', () => {
    const start = makeStart(lesson);
    expect(start.choice).toBeNull();
    expect(makeFinished(start)).toBe(false);
    expect(makeFinished({ ...start, colouring: paint(start.colouring, BACKGROUND, scene) })).toBe(true);
    expect(makeFinished({ ...start, song: { heard: true } })).toBe(true);
    let puzzle = start.puzzle;
    for (let piece = 0; piece < 6; piece++) puzzle = placePiece(puzzle, piece, undefined, lesson).state;
    expect(makeFinished({ ...start, puzzle })).toBe(true);
  });
});

describe('Διαβάζω', () => {
  const start = startReading(lesson);

  it('gives the lines in turns, the grown-up first', () => {
    expect(readLines(lesson)).toEqual([
      { text: 'Πα πα πα', reader: 'helper' },
      { text: 'Πι πι πι', reader: 'child' },
    ]);
  });

  it('moves to the next line only when the line whose turn it is has been read', () => {
    expect(readTurn(start)).toBe(0);
    expect(lineRead(start, 1)).toBe(start);
    const one = lineRead(start, 0);
    expect(readTurn(one)).toBe(1);
    expect(lineRead(one, 0)).toBe(one);
    const two = lineRead(one, 1);
    expect(readTurn(two)).toBeNull();
    expect(lineRead(two, 1)).toBe(two);
    expect(lineRead(two, 2)).toBe(two);
  });

  it('has two steps: first listen, then read together', () => {
    expect(readStepDone('listen', start)).toBe(false);
    const heard = pageHeard(start);
    expect(readStepDone('listen', heard)).toBe(true);
    expect(pageHeard(heard)).toBe(heard);
    expect(readFinished(heard)).toBe(false);
    const read = lineRead(lineRead(heard, 0), 1);
    expect(readStepDone('together', read)).toBe(true);
    expect(readFinished(read)).toBe(true);
    expect(readFinished({ heard: false, lines: [true, true] })).toBe(false);
  });

  it('asks nothing of a lesson that has no lines to read', () => {
    const bare = lessonFrom({ read_together: '' });
    expect(readLines(bare)).toEqual([]);
    expect(readFinished(startReading(bare))).toBe(true);
  });
});

describe('Παίζω: where the lesson object hides', () => {
  it('peeks out from behind the first thing that can hide it: here, the hill', () => {
    const place = hidingPlace(scene, object);
    expect(place.behind).toBe(0);
    expect(place.placement.w).toBe(223);
    // Centred on the hill, a little more than half of it above the hill's top (y = 224).
    expect(place.placement.x).toBeCloseTo(140 - 223 / 2, 0);
    const height = 223 * object.aspect;
    expect(place.placement.y + height).toBeGreaterThan(224);
    expect(place.placement.y + height * 0.5).toBeLessThan(224);
  });

  it('never hides where something drawn later would cover the part that peeks out', () => {
    // A wall in front of the hill's top: the hill is no hiding place any more.
    const wall = { word: null, shapes: [{ t: 'rect', x: 0, y: 100, w: 300, h: 200, rx: 0, fill: 'kraft' }] };
    const blocked = sceneFrom({ ...RAW_SCENE, objects: [RAW_SCENE.objects[0], wall, ...RAW_SCENE.objects.slice(1)] });
    expect(hidingPlace(blocked, object).behind).not.toBe(0);
  });

  it('skips things that are too small, too high or too thin to hide behind', () => {
    const small = sceneFrom({
      objects: [
        { word: null, shapes: [{ t: 'rect', x: 300, y: 300, w: 60, h: 60, rx: 0, fill: 'kraft' }] },
        { word: null, shapes: [{ t: 'rect', x: 100, y: 20, w: 500, h: 300, rx: 0, fill: 'kraft' }] },
        { word: null, shapes: [{ t: 'rect', x: 100, y: 440, w: 500, h: 12, rx: 0, fill: 'kraft' }] },
      ],
    });
    expect(hidingPlace(small, object)).toEqual({ placement: small.lessonObject, behind: null });
  });

  it('stays inside the picture when the hiding place is at its edge', () => {
    const edge = sceneFrom({ objects: [{ word: null, shapes: [{ t: 'rect', x: 600, y: 300, w: 180, h: 180, rx: 0, fill: 'kraft' }] }], lessonObject: { w: 160 } });
    const place = hidingPlace(edge, object);
    expect(place.behind).toBe(0);
    expect(place.placement.x).toBe(736 - 160);
    expect(place.placement.y).toBeGreaterThanOrEqual(0);
  });

  it('is the same place every time', () => {
    expect(hidingPlace(scene, object)).toEqual(hidingPlace(scene, object));
  });
});

describe('Παίζω: looking for it', () => {
  const things = ['σύννεφο', 'ομπρέλα', 'παπί'];

  it('lifts a thing that is touched and says its word; touching it again sets it down', () => {
    const lifted = seek(playStart, 'σύννεφο', lesson, things);
    expect(lifted.state).toEqual({ lifted: 'σύννεφο', found: false });
    expect(lifted.say).toEqual([{ kind: 'word', text: 'σύννεφο' }]);
    const down = seek(lifted.state, 'σύννεφο', lesson, things);
    expect(down.state).toEqual({ lifted: null, found: false });
    expect(down.say).toEqual([{ kind: 'word', text: 'σύννεφο' }]);
  });

  it('lifts one thing at a time', () => {
    const { state } = seek(seek(playStart, 'σύννεφο', lesson, things).state, 'ομπρέλα', lesson, things);
    expect(state.lifted).toBe('ομπρέλα');
  });

  it('finds the lesson object when it is touched, says its word, and keeps it found', () => {
    const found = seek(playStart, 'παπί', lesson, things);
    expect(found.state).toEqual({ lifted: null, found: true });
    expect(found.say).toEqual([{ kind: 'word', text: 'παπί' }]);
    const after = seek(found.state, 'ομπρέλα', lesson, things);
    expect(after.state).toEqual({ lifted: 'ομπρέλα', found: true });
    expect(seek(found.state, 'παπί', lesson, things).state).toBe(found.state);
  });

  it('ignores a touch on nothing', () => {
    expect(seek(playStart, 'λόφος', lesson, things)).toEqual({ state: playStart, say: [] });
  });
});
