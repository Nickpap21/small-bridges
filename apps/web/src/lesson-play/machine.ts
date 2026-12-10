import {
  SOLVE_STEPS,
  chooseWord,
  hear,
  placeTile,
  solveStepSolved,
  stageFinished,
  startProgress,
  startWriting,
  touchPicture,
  type LessonPackage,
  type Progress,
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
 * something the child did; nothing here moves on a timer.
 */
export type LessonEvent =
  | { type: 'START' }
  | { type: 'TOUCH'; word: string }
  | { type: 'HEAR'; piece: string }
  | { type: 'CHOOSE'; word: string }
  | { type: 'PLACE'; tile: string; slot?: number }
  | { type: 'TRACED'; letters: boolean[] }
  | { type: 'ERASE' }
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

  const machine = setup({
    types: { context: {} as LessonContext, events: {} as LessonEvent, emitted: {} as Say },
    actions: {
      /** One child action in, new progress and words to say out. Nothing else ever changes the context. */
      move: enqueueActions(({ context, event, enqueue }, params: { where?: 'join' | 'letters' | 'write' }) => {
        const { progress } = context;
        let change: Change = { progress, say: [] };
        if (event.type === 'TOUCH') {
          const touched = touchPicture(progress.see, event.word, things);
          change = { progress: withPart(progress, 'see', touched.state), say: touched.say };
        } else if (event.type === 'HEAR') {
          const heard = hear(progress.listen, event.piece, lesson);
          change = { progress: withPart(progress, 'listen', heard.state), say: heard.say };
        } else if (event.type === 'CHOOSE') {
          const chosen = chooseWord(progress.solve.find, event.word, lesson);
          const solve = chosen.state === progress.solve.find ? progress.solve : { ...progress.solve, find: chosen.state };
          change = { progress: withPart(progress, 'solve', solve), say: chosen.say };
        } else if (event.type === 'PLACE' && params.where) {
          change = place(progress, params.where, event.tile, event.slot);
        } else if (event.type === 'TRACED' && progress.write.mode === 'trace') {
          const before = progress.write.written;
          const written = before.map((done, index) => done || event.letters[index] === true);
          if (written.some((done, index) => done !== before[index])) {
            const whole = written.every(Boolean);
            change = { progress: { ...progress, write: { mode: 'trace', written } }, say: whole ? [{ kind: 'word', text: lesson.word }] : [] };
          }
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

    stages[stage] = {
      on: {
        NEXT: forward,
        GO_TO: back,
        ...(stage === 'see' ? { TOUCH: move } : {}),
        ...(stage === 'listen' ? { HEAR: move } : {}),
        ...(stage === 'write' ? { PLACE: { actions: { type: 'move', params: { where: 'write' } } }, TRACED: move, ERASE: move } : {}),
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
