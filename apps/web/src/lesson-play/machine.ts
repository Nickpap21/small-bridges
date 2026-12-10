import {
  MAKE_ACTIVITIES,
  READ_STEPS,
  SOLVE_STEPS,
  chooseWord,
  clearColouring,
  hear,
  isPaletteColour,
  lineRead,
  pageHeard,
  paint,
  pickPot,
  placePiece,
  placeTile,
  pressKey,
  readStepDone,
  seek,
  solveStepSolved,
  stageFinished,
  startProgress,
  startWriting,
  touchPicture,
  type LessonPackage,
  type MakeActivity,
  type MakeState,
  type PaletteColour,
  type Progress,
  type ReadStep,
  type SolveStep,
  type Stage,
  type Utterance,
} from '@small-bridges/domain';
import { enqueueActions, setup } from 'xstate';

/**
 * The lesson as one state machine, built from a lesson package (ADR 0006,
 * ADR 0011):
 *
 *   start → one state per stage, in this child's order → end
 *
 * The machine only keeps the order. What a touch or a card does, and when a
 * stage is finished, are the domain's pure functions. Every event is
 * something the child did; nothing here moves on a timer. (`SUNG` and
 * `PAGE_HEARD` say that something the child started playing has reached its
 * end.)
 */
export type LessonEvent =
  | { type: 'START' }
  | { type: 'TOUCH'; word: string }
  | { type: 'HEAR'; piece: string }
  | { type: 'CHOOSE'; word: string }
  | { type: 'PLACE'; tile: string; slot?: number }
  | { type: 'TRACED'; letters: boolean[] }
  | { type: 'ERASE' }
  | { type: 'KEY'; key: string }
  | { type: 'PICK'; activity: MakeActivity }
  | { type: 'OTHER' }
  | { type: 'POT'; colour: PaletteColour }
  | { type: 'PAINT'; region: string }
  | { type: 'WIPE' }
  | { type: 'FIT'; piece: number; slot?: number }
  | { type: 'SUNG' }
  | { type: 'PAGE_HEARD' }
  | { type: 'LINE_READ'; line: number }
  | { type: 'NEXT' }
  | { type: 'GO_TO'; stage: Stage }
  | { type: 'CLOSE' };

export interface LessonContext {
  progress: Progress;
}

/** The only thing the machine asks of the outside world: say this. */
export interface Say {
  type: 'say';
  utterances: Utterance[];
}

type Change = { progress: Progress; say: Utterance[] };

/** The things in the picture that have a word: the scene's named objects and the lesson object. */
export function touchableThings(pkg: LessonPackage): string[] {
  const named = pkg.draft.scene.objects.flatMap((object) => (object.word ? [object.word] : []));
  return [...new Set([...named, pkg.lesson.word])];
}

export function createLessonMachine(pkg: LessonPackage) {
  const { lesson, child } = pkg;
  const order = child.stageOrder;
  const things = touchableThings(pkg);
  const [first] = order;
  if (!first) throw new Error('A lesson needs at least one stage');

  /** Progress with one part replaced; the very same object when that part did not change. */
  const withPart = <K extends keyof Progress>(progress: Progress, key: K, part: Progress[K]): Progress =>
    progress[key] === part ? progress : { ...progress, [key]: part };

  const place = (progress: Progress, where: 'join' | 'letters' | 'write', tile: string, slot: number | undefined): Change => {
    if (where === 'write') {
      if (progress.write.mode !== 'cards') return { progress, say: [] };
      const placed = placeTile(progress.write.cards, tile, slot);
      const cards = placed.arrangement;
      return { progress: cards === progress.write.cards ? progress : { ...progress, write: { mode: 'cards', cards } }, say: placed.say };
    }
    const placed = placeTile(progress.solve[where], tile, slot);
    const solve = placed.arrangement === progress.solve[where] ? progress.solve : { ...progress.solve, [where]: placed.arrangement };
    return { progress: withPart(progress, 'solve', solve), say: placed.say };
  };

  /** What the child does while making. Each activity answers only to its own events. */
  const make = (progress: Progress, event: LessonEvent): Change => {
    const before = progress.make;
    let after: MakeState = before;
    let say: Utterance[] = [];
    if (event.type === 'PICK' && MAKE_ACTIVITIES.includes(event.activity)) {
      after = before.choice === event.activity ? before : { ...before, choice: event.activity };
    } else if (event.type === 'OTHER') {
      after = before.choice === null ? before : { ...before, choice: null };
    } else if (before.choice === 'colouring') {
      let colouring = before.colouring;
      if (event.type === 'POT' && isPaletteColour(event.colour)) colouring = pickPot(colouring, event.colour);
      if (event.type === 'PAINT') colouring = paint(colouring, event.region, pkg.draft.scene);
      if (event.type === 'WIPE') colouring = clearColouring(colouring);
      after = colouring === before.colouring ? before : { ...before, colouring };
    } else if (before.choice === 'puzzle' && event.type === 'FIT') {
      const fitted = placePiece(before.puzzle, event.piece, event.slot, lesson);
      after = fitted.state === before.puzzle ? before : { ...before, puzzle: fitted.state };
      say = fitted.say;
    } else if (before.choice === 'song' && event.type === 'SUNG') {
      after = before.song.heard ? before : { ...before, song: { heard: true } };
    }
    return { progress: withPart(progress, 'make', after), say };
  };

  const machine = setup({
    types: { context: {} as LessonContext, events: {} as LessonEvent, emitted: {} as Say },
    actions: {
      /** One child action in, new progress and words to say out. Nothing else ever changes the context. */
      move: enqueueActions(({ context, event, enqueue }, params: { where?: 'join' | 'letters' | 'write' | 'make' | 'play' }) => {
        const { progress } = context;
        let change: Change = { progress, say: [] };
        if (params.where === 'make') {
          change = make(progress, event);
        } else if (event.type === 'TOUCH' && params.where === 'play') {
          const sought = seek(progress.play, event.word, lesson, things);
          change = { progress: withPart(progress, 'play', sought.state), say: sought.say };
        } else if (event.type === 'PAGE_HEARD') {
          change = { progress: withPart(progress, 'read', pageHeard(progress.read)), say: [] };
        } else if (event.type === 'LINE_READ') {
          change = { progress: withPart(progress, 'read', lineRead(progress.read, event.line)), say: [] };
        } else if (event.type === 'TOUCH') {
          const touched = touchPicture(progress.see, event.word, things);
          change = { progress: withPart(progress, 'see', touched.state), say: touched.say };
        } else if (event.type === 'HEAR') {
          const heard = hear(progress.listen, event.piece, lesson);
          change = { progress: withPart(progress, 'listen', heard.state), say: heard.say };
        } else if (event.type === 'CHOOSE') {
          const chosen = chooseWord(progress.solve.find, event.word, lesson);
          const solve = chosen.state === progress.solve.find ? progress.solve : { ...progress.solve, find: chosen.state };
          change = { progress: withPart(progress, 'solve', solve), say: chosen.say };
        } else if (event.type === 'PLACE' && (params.where === 'join' || params.where === 'letters' || params.where === 'write')) {
          change = place(progress, params.where, event.tile, event.slot);
        } else if (event.type === 'TRACED' && progress.write.mode === 'trace') {
          const before = progress.write.written;
          const written = before.map((done, index) => done || event.letters[index] === true);
          if (written.some((done, index) => done !== before[index])) {
            const whole = written.every(Boolean);
            change = { progress: { ...progress, write: { mode: 'trace', written } }, say: whole ? [{ kind: 'word', text: lesson.word }] : [] };
          }
        } else if (event.type === 'KEY' && progress.write.mode === 'keyboard') {
          const pressed = pressKey(progress.write.keys, event.key);
          change = { progress: pressed.typing === progress.write.keys ? progress : { ...progress, write: { mode: 'keyboard', keys: pressed.typing } }, say: pressed.say };
        } else if (event.type === 'ERASE') {
          change = { progress: { ...progress, write: startWriting(lesson, child.writingMode) }, say: [] };
        }
        if (change.progress !== progress) enqueue.assign({ progress: change.progress });
        if (change.say.length > 0) enqueue.emit({ type: 'say', utterances: change.say });
      }),
      fresh: enqueueActions(({ enqueue }) => enqueue.assign({ progress: startProgress(lesson, child.writingMode) })),
    },
    guards: {
      finished: ({ context }, params: { stage: Stage }) => stageFinished(params.stage, context.progress, lesson),
      stepSolved: ({ context }, params: { step: SolveStep }) => solveStepSolved(params.step, context.progress.solve),
      readStepDone: ({ context }, params: { step: ReadStep }) => readStepDone(params.step, context.progress.read),
      asked: ({ event }, params: { stage: Stage }) => event.type === 'GO_TO' && event.stage === params.stage,
    },
  });

  type StageConfig = Parameters<typeof machine.createMachine>[0]['states'];
  const stages: NonNullable<StageConfig> = {};

  order.forEach((stage, index) => {
    const next = order[index + 1] ?? 'end';
    const forward = { guard: { type: 'finished' as const, params: { stage } }, target: `#lesson.${next}` };
    // A plank already crossed can be walked back to. Nothing is lost by going back.
    const back = order.slice(0, index).map((earlier) => ({ guard: { type: 'asked' as const, params: { stage: earlier } }, target: `#lesson.${earlier}` }));
    const move = { actions: { type: 'move' as const, params: {} } };

    if (stage === 'solve') {
      const [find, join, letters] = SOLVE_STEPS;
      stages.solve = {
        initial: 'arrive',
        on: { GO_TO: back },
        states: {
          // Coming here, by walking on or by walking back, the child lands on the first step that is still open.
          arrive: {
            always: [
              { guard: { type: 'finished', params: { stage } }, target: 'done' },
              { guard: { type: 'stepSolved', params: { step: join } }, target: letters },
              { guard: { type: 'stepSolved', params: { step: find } }, target: join },
              { target: find },
            ],
          },
          find: { on: { CHOOSE: move, NEXT: { guard: { type: 'stepSolved', params: { step: find } }, target: join } } },
          join: {
            on: {
              PLACE: { actions: { type: 'move', params: { where: 'join' } } },
              NEXT: { guard: { type: 'stepSolved', params: { step: join } }, target: letters },
            },
          },
          // The last letter makes the word: the same touch that finishes this step shows the word made.
          letters: {
            on: { PLACE: { actions: { type: 'move', params: { where: 'letters' } } } },
            always: { guard: { type: 'stepSolved', params: { step: letters } }, target: 'done' },
          },
          done: { on: { NEXT: forward } },
        },
      };
      return;
    }

    if (stage === 'read') {
      const [listen, together] = READ_STEPS;
      const heard = { guard: { type: 'readStepDone' as const, params: { step: listen } }, target: together };
      stages.read = {
        initial: 'arrive',
        on: { GO_TO: back },
        states: {
          // A lesson with no lines to read has only the first step, and that one asks nothing.
          arrive: { always: [{ guard: { type: 'finished', params: { stage } }, target: lesson.readTogether.length > 0 ? together : listen }, heard, { target: listen }] },
          listen: { on: { PAGE_HEARD: move, NEXT: [forward, heard] } },
          together: { on: { LINE_READ: move, NEXT: forward } },
        },
      };
      return;
    }

    const making = { actions: { type: 'move' as const, params: { where: 'make' as const } } };
    stages[stage] = {
      on: {
        NEXT: forward,
        GO_TO: back,
        ...(stage === 'see' ? { TOUCH: move } : {}),
        ...(stage === 'listen' ? { HEAR: move } : {}),
        ...(stage === 'write' ? { PLACE: { actions: { type: 'move', params: { where: 'write' } } }, TRACED: move, ERASE: move, KEY: move } : {}),
        ...(stage === 'make' ? { PICK: making, OTHER: making, POT: making, PAINT: making, WIPE: making, FIT: making, SUNG: making } : {}),
        ...(stage === 'play' ? { TOUCH: { actions: { type: 'move', params: { where: 'play' } } } } : {}),
      },
    };
  });

  return machine.createMachine({
    id: 'lesson',
    initial: 'start',
    context: { progress: startProgress(lesson, child.writingMode) },
    states: {
      start: { on: { START: first } },
      ...stages,
      // «Κλείσε» puts the lesson away: it is back at its start, with nothing on the table.
      end: { on: { CLOSE: { target: 'start', actions: 'fresh' } } },
    },
  });
}

export type LessonMachine = ReturnType<typeof createLessonMachine>;
