import { BACKGROUND, STAGES, buildStageOrder, findChoices, listenPieces, readLines, trayPieces, trayTiles, type Arrangement, type ChildSettings, type Stage, type Utterance, type WritingMode } from '@small-bridges/domain';
import { describe, expect, it } from 'vitest';
import { createActor, type Actor } from 'xstate';
import { buildBundledPackage, defaultChild } from '../content/bundled';
import { createLessonMachine, type LessonMachine } from './machine';

function lessonFor(change: Partial<ChildSettings> = {}) {
  const pkg = buildBundledPackage({ ...defaultChild, ...change });
  const machine = createLessonMachine(pkg);
  const actor = createActor(machine);
  const said: Utterance[][] = [];
  actor.on('say', (event) => said.push(event.utterances));
  actor.start();
  return { pkg, machine, actor, said, at: () => actor.getSnapshot().value, progress: () => actor.getSnapshot().context.progress };
}

type Lesson = ReturnType<typeof lessonFor>;

/** Puts every piece where it belongs, by tapping. */
function arrange(lesson: Lesson, pick: () => Arrangement) {
  for (const target of pick().targets) {
    const tile = trayTiles(pick()).find((candidate) => candidate.text === target);
    if (!tile) throw new Error(`no tile "${target}" left in the tray`);
    lesson.actor.send({ type: 'PLACE', tile: tile.id });
  }
}

/** Does what a child does to finish a stage, without walking on. */
function finish(lesson: Lesson, stage: Stage) {
  const { actor, pkg } = lesson;
  if (stage === 'see') actor.send({ type: 'TOUCH', word: pkg.lesson.word });
  if (stage === 'listen') {
    for (const piece of listenPieces(pkg.lesson)) if (piece.kind !== 'letter') actor.send({ type: 'HEAR', piece: piece.id });
  }
  if (stage === 'solve') {
    actor.send({ type: 'CHOOSE', word: pkg.lesson.word });
    actor.send({ type: 'NEXT' });
    arrange(lesson, () => lesson.progress().solve.join);
    actor.send({ type: 'NEXT' });
    arrange(lesson, () => lesson.progress().solve.letters);
  }
  if (stage === 'write') {
    const write = lesson.progress().write;
    if (write.mode === 'trace') actor.send({ type: 'TRACED', letters: write.written.map(() => true) });
    else if (write.mode === 'keyboard') for (const letter of write.keys.targets) actor.send({ type: 'KEY', key: letter.normalize('NFD').charAt(0) });
    else
      arrange(lesson, () => {
        const now = lesson.progress().write;
        if (now.mode !== 'cards') throw new Error('expected cards');
        return now.cards;
      });
  }
  if (stage === 'make') {
    actor.send({ type: 'PICK', activity: 'colouring' });
    actor.send({ type: 'PAINT', region: BACKGROUND });
  }
  if (stage === 'read') {
    actor.send({ type: 'PAGE_HEARD' });
    actor.send({ type: 'NEXT' });
    readLines(pkg.lesson).forEach((_, line) => actor.send({ type: 'LINE_READ', line }));
  }
  if (stage === 'play') actor.send({ type: 'TOUCH', word: pkg.lesson.word });
}

function walkTo(lesson: Lesson, stage: Stage | 'end') {
  lesson.actor.send({ type: 'START' });
  for (const current of lesson.pkg.child.stageOrder) {
    if (current === stage) return;
    finish(lesson, current);
    lesson.actor.send({ type: 'NEXT' });
  }
}

const ORDERS: Stage[][] = [
  buildStageOrder(),
  buildStageOrder(['write', 'solve', 'listen', 'see', 'play', 'read', 'make']),
  buildStageOrder(['solve', 'see', 'make', 'listen', 'play', 'write', 'read']),
  buildStageOrder(['play', 'make', 'read', 'write', 'solve', 'listen', 'see']),
];

describe('the way across', () => {
  it('starts on the bank and waits for the child', () => {
    const lesson = lessonFor();
    expect(lesson.at()).toBe('start');
    lesson.actor.send({ type: 'NEXT' });
    expect(lesson.at()).toBe('start');
    lesson.actor.send({ type: 'START' });
    expect(lesson.at()).toBe('see');
  });

  for (const order of ORDERS) {
    it(`reaches the end in the order ${order.join(' → ')}, with «Δείχνω» last`, () => {
      const lesson = lessonFor({ stageOrder: order });
      const visited: unknown[] = [];
      lesson.actor.send({ type: 'START' });
      for (const stage of order) {
        const at = lesson.at();
        visited.push(typeof at === 'string' ? at : Object.keys(at)[0]);
        finish(lesson, stage);
        lesson.actor.send({ type: 'NEXT' });
      }
      expect(visited).toEqual(order);
      expect(visited.at(-1)).toBe('show');
      expect(lesson.at()).toBe('end');
    });
  }

  it('does not let the child walk on from a stage that is not finished', () => {
    const lesson = lessonFor();
    lesson.actor.send({ type: 'START' });
    lesson.actor.send({ type: 'NEXT' });
    expect(lesson.at()).toBe('see');
    lesson.actor.send({ type: 'TOUCH', word: 'ομπρέλα' });
    lesson.actor.send({ type: 'NEXT' });
    expect(lesson.at()).toBe('see');
    lesson.actor.send({ type: 'TOUCH', word: 'παπί' });
    lesson.actor.send({ type: 'NEXT' });
    expect(lesson.at()).toBe('listen');
  });

  it('ignores what belongs to another stage', () => {
    const lesson = lessonFor();
    lesson.actor.send({ type: 'START' });
    const before = lesson.progress();
    lesson.actor.send({ type: 'HEAR', piece: 'word' });
    lesson.actor.send({ type: 'CHOOSE', word: 'παπί' });
    lesson.actor.send({ type: 'PLACE', tile: 'syllable-0' });
    lesson.actor.send({ type: 'TRACED', letters: [true, true, true, true] });
    expect(lesson.progress()).toBe(before);
    expect(lesson.said).toEqual([]);
  });

  it('puts the lesson away on «Κλείσε»: back at the start with nothing on the table', () => {
    const lesson = lessonFor();
    const fresh = lesson.progress();
    walkTo(lesson, 'end');
    expect(lesson.at()).toBe('end');
    lesson.actor.send({ type: 'GO_TO', stage: 'see' });
    expect(lesson.at()).toBe('end');
    lesson.actor.send({ type: 'CLOSE' });
    expect(lesson.at()).toBe('start');
    expect(lesson.progress()).toEqual(fresh);
  });

  it('has no timers: nothing in the machine happens after a delay', () => {
    const { machine } = lessonFor();
    const delayed = (node: LessonMachine['root']): boolean => node.after.length > 0 || Object.values(node.states).some(delayed);
    expect(delayed(machine.root)).toBe(false);
  });
});

describe('Βλέπω and Ακούω', () => {
  it('says the word of each thing touched and remembers which were touched, not how often', () => {
    const lesson = lessonFor();
    lesson.actor.send({ type: 'START' });
    lesson.actor.send({ type: 'TOUCH', word: 'σύννεφο' });
    lesson.actor.send({ type: 'TOUCH', word: 'σύννεφο' });
    lesson.actor.send({ type: 'TOUCH', word: 'παπί' });
    lesson.actor.send({ type: 'TOUCH', word: 'κάτι άλλο' });
    expect(lesson.said).toEqual([[{ kind: 'word', text: 'σύννεφο' }], [{ kind: 'word', text: 'σύννεφο' }], [{ kind: 'word', text: 'παπί' }]]);
    expect(lesson.progress().see).toEqual({ last: 'παπί', touched: ['σύννεφο', 'παπί'] });
  });

  it('lets the child hear letters, syllables and the word, and is finished after the syllables and the word', () => {
    const lesson = lessonFor();
    walkTo(lesson, 'listen');
    lesson.actor.send({ type: 'HEAR', piece: 'syllable-0' });
    lesson.actor.send({ type: 'HEAR', piece: 'letter-0-0' });
    lesson.actor.send({ type: 'HEAR', piece: 'syllable-1' });
    lesson.actor.send({ type: 'NEXT' });
    expect(lesson.at()).toBe('listen');
    lesson.actor.send({ type: 'HEAR', piece: 'word' });
    expect(lesson.said.at(-1)).toEqual([{ kind: 'word', text: 'παπί' }]);
    lesson.actor.send({ type: 'NEXT' });
    expect(lesson.at()).toEqual({ solve: 'find' });
  });
});

describe('Λύνω', () => {
  it('goes through its three steps and shows the word made as soon as the last letter is placed', () => {
    const lesson = lessonFor();
    walkTo(lesson, 'solve');
    expect(lesson.at()).toEqual({ solve: 'find' });
    lesson.actor.send({ type: 'NEXT' });
    expect(lesson.at()).toEqual({ solve: 'find' });

    lesson.actor.send({ type: 'CHOOSE', word: 'παπί' });
    expect(lesson.at()).toEqual({ solve: 'find' });
    lesson.actor.send({ type: 'NEXT' });
    expect(lesson.at()).toEqual({ solve: 'join' });

    arrange(lesson, () => lesson.progress().solve.join);
    expect(lesson.said.at(-1)).toEqual([
      { kind: 'syllable', text: 'πί' },
      { kind: 'word', text: 'παπί' },
    ]);
    lesson.actor.send({ type: 'NEXT' });
    expect(lesson.at()).toEqual({ solve: 'letters' });

    arrange(lesson, () => lesson.progress().solve.letters);
    expect(lesson.at()).toEqual({ solve: 'done' });
    lesson.actor.send({ type: 'NEXT' });
    expect(lesson.at()).toBe('write');
  });

  it('after a wrong word nothing changes except that the card has sunk and its word is said', () => {
    const lesson = lessonFor();
    walkTo(lesson, 'solve');
    const before = lesson.progress();
    const wrong = findChoices(lesson.pkg.lesson).find((word) => word !== lesson.pkg.lesson.word);
    if (!wrong) throw new Error('no wrong word');

    lesson.actor.send({ type: 'CHOOSE', word: wrong });
    expect(lesson.at()).toEqual({ solve: 'find' });
    expect(lesson.said.at(-1)).toEqual([{ kind: 'word', text: wrong }]);
    expect(lesson.progress()).toEqual({ ...before, solve: { ...before.solve, find: { found: false, sunk: [wrong] } } });

    const once = lesson.progress();
    lesson.actor.send({ type: 'CHOOSE', word: wrong });
    lesson.actor.send({ type: 'CHOOSE', word: wrong });
    expect(lesson.progress()).toBe(once);
    expect(lesson.said.slice(-2)).toEqual([[{ kind: 'word', text: wrong }], [{ kind: 'word', text: wrong }]]);
  });

  it('after a syllable in the wrong place nothing changes except that it has sunk and is said; it can be used again', () => {
    const lesson = lessonFor();
    walkTo(lesson, 'solve');
    lesson.actor.send({ type: 'CHOOSE', word: 'παπί' });
    lesson.actor.send({ type: 'NEXT' });
    const before = lesson.progress();
    const second = before.solve.join.tiles.find((tile) => tile.text === 'πί');
    if (!second) throw new Error('no tile');

    lesson.actor.send({ type: 'PLACE', tile: second.id, slot: 0 });
    expect(lesson.at()).toEqual({ solve: 'join' });
    expect(lesson.said.at(-1)).toEqual([{ kind: 'syllable', text: 'πί' }]);
    expect(lesson.progress().solve.join).toEqual({ ...before.solve.join, sunk: [second.id] });

    lesson.actor.send({ type: 'PLACE', tile: second.id, slot: 1 });
    expect(lesson.progress().solve.join.slots[1]).toBe(second.id);
    expect(lesson.progress().solve.join.sunk).toEqual([]);
  });

  it('keeps no count of tries, no score and no times, whatever the child does', () => {
    const lesson = lessonFor();
    walkTo(lesson, 'solve');
    for (const word of ['πίτα', 'πανί', 'πίτα', 'παπί']) lesson.actor.send({ type: 'CHOOSE', word });
    lesson.actor.send({ type: 'NEXT' });
    lesson.actor.send({ type: 'PLACE', tile: 'syllable-2' });
    const stored = JSON.stringify(lesson.actor.getPersistedSnapshot());
    expect(stored).not.toMatch(/count|tries|attempt|score|wrong|mistake|time|date|\d{4}-\d{2}/i);
    const numbers = stored.match(/:\s*-?\d+(\.\d+)?/g) ?? [];
    expect(numbers).toEqual([]);
  });
});

describe('Γράφω', () => {
  it('with a finger: letters stay written as they are traced, «Σβήσε» clears them, the word is said when it is whole', () => {
    const lesson = lessonFor({ writingMode: 'trace' });
    walkTo(lesson, 'write');
    lesson.actor.send({ type: 'TRACED', letters: [true, true, false, false] });
    lesson.actor.send({ type: 'TRACED', letters: [false, false, false, true] });
    expect(lesson.progress().write).toEqual({ mode: 'trace', written: [true, true, false, true] });
    lesson.actor.send({ type: 'NEXT' });
    expect(lesson.at()).toBe('write');

    lesson.actor.send({ type: 'ERASE' });
    expect(lesson.progress().write).toEqual({ mode: 'trace', written: [false, false, false, false] });

    const saidBefore = lesson.said.length;
    lesson.actor.send({ type: 'TRACED', letters: [true, true, true, true] });
    expect(lesson.said.slice(saidBefore)).toEqual([[{ kind: 'word', text: 'παπί' }]]);
    lesson.actor.send({ type: 'TRACED', letters: [true, true, true, true] });
    expect(lesson.said).toHaveLength(saidBefore + 1);
    lesson.actor.send({ type: 'NEXT' });
    expect(lesson.at()).toBe('make');
  });

  it('with keys: the next letter is written and said, any other key only says its letter, and the last letter says the word', () => {
    const lesson = lessonFor({ writingMode: 'keyboard' });
    walkTo(lesson, 'write');
    const keys = () => {
      const write = lesson.progress().write;
      if (write.mode !== 'keyboard') throw new Error('expected keys');
      return write.keys;
    };
    lesson.actor.send({ type: 'KEY', key: 'τ' });
    expect(keys()).toMatchObject({ written: 0, sunk: 'τ' });
    expect(lesson.said.at(-1)).toEqual([{ kind: 'letter', text: 'τ' }]);
    lesson.actor.send({ type: 'NEXT' });
    expect(lesson.at()).toBe('write');

    for (const key of ['π', 'α', 'π']) lesson.actor.send({ type: 'KEY', key });
    expect(keys()).toMatchObject({ written: 3, sunk: null });
    lesson.actor.send({ type: 'KEY', key: 'ι' });
    expect(lesson.said.at(-1)).toEqual([
      { kind: 'letter', text: 'ί' },
      { kind: 'word', text: 'παπί' },
    ]);
    lesson.actor.send({ type: 'NEXT' });
    expect(lesson.at()).toBe('make');
  });

  it('a key means nothing to a child who writes with a finger or with cards', () => {
    for (const mode of ['trace', 'cards'] satisfies WritingMode[]) {
      const lesson = lessonFor({ writingMode: mode });
      walkTo(lesson, 'write');
      const before = lesson.progress();
      lesson.actor.send({ type: 'KEY', key: 'π' });
      expect(lesson.progress()).toBe(before);
    }
  });

  for (const mode of ['cards'] satisfies WritingMode[]) {
    it(`with cards: every letter of the word, with letters that do not belong`, () => {
      const lesson = lessonFor({ writingMode: mode });
      walkTo(lesson, 'write');
      const write = lesson.progress().write;
      if (write.mode !== 'cards') throw new Error('expected cards');
      expect(write.cards.tiles.map((tile) => tile.text).sort((a, b) => a.localeCompare(b, 'el'))).toEqual(['α', 'ί', 'ν', 'π', 'π', 'τ']);

      const stray = write.cards.tiles.find((tile) => tile.text === 'τ');
      if (!stray) throw new Error('no stray letter');
      lesson.actor.send({ type: 'PLACE', tile: stray.id });
      expect(lesson.said.at(-1)).toEqual([{ kind: 'letter', text: 'τ' }]);

      finish(lesson, 'write');
      lesson.actor.send({ type: 'NEXT' });
      expect(lesson.at()).toBe('make');
    });
  }
});

describe('Φτιάχνω', () => {
  it('waits for the child to choose, and remembers what they chose', () => {
    const lesson = lessonFor();
    walkTo(lesson, 'make');
    expect(lesson.at()).toBe('make');
    expect(lesson.progress().make.choice).toBeNull();
    lesson.actor.send({ type: 'NEXT' });
    expect(lesson.at()).toBe('make');

    lesson.actor.send({ type: 'PICK', activity: 'puzzle' });
    expect(lesson.progress().make.choice).toBe('puzzle');
    lesson.actor.send({ type: 'GO_TO', stage: 'see' });
    // See, Listen, Solve (at «the word is made») and Write are finished already: four steps forward.
    for (let step = 0; step < 4; step++) lesson.actor.send({ type: 'NEXT' });
    expect(lesson.at()).toBe('make');
    expect(lesson.progress().make.choice).toBe('puzzle');
  });

  it('colours with the pot in hand; «Σβήσε» wipes the page; one touch of colour is enough to walk on', () => {
    const lesson = lessonFor();
    walkTo(lesson, 'make');
    lesson.actor.send({ type: 'PICK', activity: 'colouring' });
    lesson.actor.send({ type: 'POT', colour: 'blue' });
    lesson.actor.send({ type: 'PAINT', region: '1-0' });
    expect(lesson.progress().make.colouring).toEqual({ pot: 'blue', fills: { '1-0': 'blue' } });
    lesson.actor.send({ type: 'WIPE' });
    expect(lesson.progress().make.colouring).toEqual({ pot: 'blue', fills: {} });
    lesson.actor.send({ type: 'NEXT' });
    expect(lesson.at()).toBe('make');
    lesson.actor.send({ type: 'PAINT', region: BACKGROUND });
    lesson.actor.send({ type: 'NEXT' });
    expect(lesson.at()).toEqual({ read: 'listen' });
  });

  it('puts the puzzle together piece by piece and says the word at the last one', () => {
    const lesson = lessonFor();
    walkTo(lesson, 'make');
    lesson.actor.send({ type: 'PICK', activity: 'puzzle' });
    lesson.said.length = 0;
    const [first, second] = trayPieces(lesson.progress().make.puzzle) as [number, number];
    lesson.actor.send({ type: 'FIT', piece: first, slot: second });
    expect(lesson.progress().make.puzzle).toMatchObject({ placed: [], sunk: [first] });
    for (const piece of trayPieces(lesson.progress().make.puzzle)) lesson.actor.send({ type: 'FIT', piece });
    expect(lesson.progress().make.puzzle.placed).toHaveLength(6);
    expect(lesson.said).toEqual([[{ kind: 'word', text: 'παπί' }]]);
    lesson.actor.send({ type: 'NEXT' });
    expect(lesson.at()).toEqual({ read: 'listen' });
  });

  it('is finished by the song once it has been heard to the end', () => {
    const lesson = lessonFor();
    walkTo(lesson, 'make');
    lesson.actor.send({ type: 'PICK', activity: 'song' });
    lesson.actor.send({ type: 'NEXT' });
    expect(lesson.at()).toBe('make');
    lesson.actor.send({ type: 'SUNG' });
    expect(lesson.progress().make.song.heard).toBe(true);
    lesson.actor.send({ type: 'NEXT' });
    expect(lesson.at()).toEqual({ read: 'listen' });
  });

  it('lets the child choose something else and keeps what they had made', () => {
    const lesson = lessonFor();
    walkTo(lesson, 'make');
    lesson.actor.send({ type: 'PICK', activity: 'colouring' });
    lesson.actor.send({ type: 'PAINT', region: '0-0' });
    lesson.actor.send({ type: 'OTHER' });
    expect(lesson.progress().make.choice).toBeNull();
    lesson.actor.send({ type: 'PICK', activity: 'song' });
    expect(lesson.progress().make.colouring.fills).toEqual({ '0-0': 'yellow' });
  });

  it('ignores what belongs to an activity the child is not doing', () => {
    const lesson = lessonFor();
    walkTo(lesson, 'make');
    const choosing = lesson.progress();
    lesson.actor.send({ type: 'PAINT', region: BACKGROUND });
    lesson.actor.send({ type: 'FIT', piece: 0 });
    lesson.actor.send({ type: 'SUNG' });
    lesson.actor.send({ type: 'WIPE' });
    expect(lesson.progress()).toBe(choosing);
    lesson.actor.send({ type: 'PICK', activity: 'song' });
    const singing = lesson.progress();
    lesson.actor.send({ type: 'PAINT', region: BACKGROUND });
    lesson.actor.send({ type: 'FIT', piece: 0 });
    lesson.actor.send({ type: 'POT', colour: 'blue' });
    expect(lesson.progress()).toBe(singing);
  });
});

describe('Διαβάζω', () => {
  it('first listens, then reads in turns, and walks on when every line has been read', () => {
    const lesson = lessonFor();
    walkTo(lesson, 'read');
    expect(lesson.at()).toEqual({ read: 'listen' });
    lesson.actor.send({ type: 'NEXT' });
    lesson.actor.send({ type: 'LINE_READ', line: 0 });
    expect(lesson.at()).toEqual({ read: 'listen' });
    expect(lesson.progress().read).toEqual({ heard: false, lines: [false, false] });

    lesson.actor.send({ type: 'PAGE_HEARD' });
    lesson.actor.send({ type: 'NEXT' });
    expect(lesson.at()).toEqual({ read: 'together' });
    lesson.actor.send({ type: 'LINE_READ', line: 1 });
    expect(lesson.progress().read.lines).toEqual([false, false]);
    lesson.actor.send({ type: 'LINE_READ', line: 0 });
    lesson.actor.send({ type: 'NEXT' });
    expect(lesson.at()).toEqual({ read: 'together' });
    lesson.actor.send({ type: 'LINE_READ', line: 1 });
    lesson.actor.send({ type: 'NEXT' });
    expect(lesson.at()).toBe('play');
  });

  it('comes back to reading in turns once the page has been heard', () => {
    const lesson = lessonFor();
    walkTo(lesson, 'read');
    lesson.actor.send({ type: 'PAGE_HEARD' });
    lesson.actor.send({ type: 'GO_TO', stage: 'make' });
    lesson.actor.send({ type: 'NEXT' });
    expect(lesson.at()).toEqual({ read: 'together' });
  });
});

describe('Παίζω and Δείχνω', () => {
  it('lifts the things that are touched and is finished when the lesson object is found', () => {
    const lesson = lessonFor();
    walkTo(lesson, 'play');
    lesson.said.length = 0;
    lesson.actor.send({ type: 'TOUCH', word: 'σύννεφο' });
    expect(lesson.progress().play).toEqual({ lifted: 'σύννεφο', found: false });
    expect(lesson.progress().see.last).toBe('παπί');
    lesson.actor.send({ type: 'NEXT' });
    expect(lesson.at()).toBe('play');
    lesson.actor.send({ type: 'TOUCH', word: 'παπί' });
    expect(lesson.progress().play).toEqual({ lifted: null, found: true });
    expect(lesson.said).toEqual([[{ kind: 'word', text: 'σύννεφο' }], [{ kind: 'word', text: 'παπί' }]]);
    lesson.actor.send({ type: 'NEXT' });
    expect(lesson.at()).toBe('show');
  });

  it('leaves «Δείχνω» when the child says they have shown it', () => {
    const lesson = lessonFor();
    walkTo(lesson, 'show');
    expect(lesson.at()).toBe('show');
    lesson.actor.send({ type: 'NEXT' });
    expect(lesson.at()).toBe('end');
  });
});

describe('walking back', () => {
  it('goes to any plank already crossed and to no other, and loses nothing', () => {
    const lesson = lessonFor();
    walkTo(lesson, 'write');
    const before = lesson.progress();

    lesson.actor.send({ type: 'GO_TO', stage: 'make' });
    expect(lesson.at()).toBe('write');
    lesson.actor.send({ type: 'GO_TO', stage: 'write' });
    expect(lesson.at()).toBe('write');

    lesson.actor.send({ type: 'GO_TO', stage: 'see' });
    expect(lesson.at()).toBe('see');
    expect(lesson.progress()).toBe(before);

    lesson.actor.send({ type: 'NEXT' });
    lesson.actor.send({ type: 'NEXT' });
    expect(lesson.at()).toEqual({ solve: 'done' });
    lesson.actor.send({ type: 'NEXT' });
    expect(lesson.at()).toBe('write');
  });

  it('returns to «Λύνω» at the first step that is still open', () => {
    const lesson = lessonFor({ stageOrder: buildStageOrder(['solve', 'see']) });
    lesson.actor.send({ type: 'START' });
    lesson.actor.send({ type: 'CHOOSE', word: 'παπί' });
    lesson.actor.send({ type: 'NEXT' });
    expect(lesson.at()).toEqual({ solve: 'join' });
    // Nothing is crossed yet, so there is nowhere to go back to.
    for (const stage of STAGES) lesson.actor.send({ type: 'GO_TO', stage });
    expect(lesson.at()).toEqual({ solve: 'join' });
  });
});

describe('leaving and coming back', () => {
  function stored(actor: Actor<LessonMachine>) {
    return JSON.parse(JSON.stringify(actor.getPersistedSnapshot())) as ReturnType<typeof actor.getPersistedSnapshot>;
  }

  for (const mode of ['trace', 'cards'] satisfies WritingMode[]) {
    it(`resumes exactly where it stopped, at every point of the lesson (${mode})`, () => {
      const lesson = lessonFor({ writingMode: mode });
      const { machine } = lesson;
      let actor = lesson.actor;
      let points = 0;

      /** After every single thing the child does, the tablet is closed and opened again. */
      const send = (event: Parameters<typeof actor.send>[0]) => {
        actor.send(event);
        const before = actor.getSnapshot();
        const reopened = createActor(machine, { snapshot: stored(actor) }).start();
        expect(reopened.getSnapshot().value).toEqual(before.value);
        expect(reopened.getSnapshot().context).toEqual(before.context);
        actor = reopened;
        points += 1;
      };
      const resumed = { ...lesson, actor: { send } as typeof actor, progress: () => actor.getSnapshot().context.progress };

      send({ type: 'START' });
      for (const stage of lesson.pkg.child.stageOrder) {
        finish(resumed, stage);
        send({ type: 'NEXT' });
      }
      expect(actor.getSnapshot().value).toBe('end');
      expect(points).toBeGreaterThan(20);
    });
  }
});
