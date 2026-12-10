import { SOLVE_STEPS, stageFinished, type BridgePosition, type LessonPackage, type Stage, type Utterance } from '@small-bridges/domain';
import { useActorRef, useSelector } from '@xstate/react';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { SnapshotFrom, StateValue } from 'xstate';
import type { LessonEvent, LessonMachine } from '../lesson-play/machine';
import { deviceVoice } from '../lesson-play/speaker';
import type { Frame } from './Board';
import { ListenBoard } from './ListenBoard';
import { EndBoard, SoonBoard } from './OtherBoards';
import { SeeBoard } from './SeeBoard';
import { ArrangeBoard, FindBoard, MadeBoard } from './SolveBoards';
import { StartBoard } from './StartBoard';
import { WriteBoard } from './WriteBoard';

interface Props {
  pkg: LessonPackage;
  machine: LessonMachine;
  /** The child's saved place, already checked. */
  saved: SnapshotFrom<LessonMachine> | undefined;
  onSave: (snapshot: unknown) => void;
}

/** The board on screen: a stage, or a step inside Λύνω. */
type Screen = 'start' | 'end' | Exclude<Stage, 'solve'> | 'find' | 'join' | 'letters' | 'made';

function screenOf(value: StateValue): Screen {
  if (typeof value === 'string') return value as Screen;
  const step = value.solve;
  return step === 'done' ? 'made' : step === 'join' || step === 'letters' ? step : 'find';
}

/** Events with which the child walks. Whatever was being said stops when they walk on. */
const WALKING: readonly LessonEvent['type'][] = ['START', 'NEXT', 'GO_TO', 'CLOSE'];

/**
 * Plays one lesson. It shows the board for the state the machine is in,
 * passes on what the child does, says what the machine asks to be said, and
 * saves the child's place after every step.
 */
export function LessonPlayer({ pkg, machine, saved, onSave }: Props) {
  const { t } = useTranslation();
  const actor = useActorRef(machine, saved ? { snapshot: saved } : {});
  const value = useSelector(actor, (snapshot) => snapshot.value);
  const progress = useSelector(actor, (snapshot) => snapshot.context.progress);
  const speaker = useMemo(() => deviceVoice(pkg.child.sound), [pkg.child.sound]);

  useEffect(() => {
    const saving = actor.subscribe(() => onSave(actor.getPersistedSnapshot()));
    const speaking = actor.on('say', (event) => speaker.say(event.utterances));
    return () => {
      saving.unsubscribe();
      speaking.unsubscribe();
      speaker.stop();
    };
  }, [actor, onSave, speaker]);

  const { lesson, child, draft } = pkg;
  const order = child.stageOrder;
  const screen = screenOf(value);
  const stage: Stage | null = screen === 'start' || screen === 'end' ? null : screen === 'find' || screen === 'join' || screen === 'letters' || screen === 'made' ? 'solve' : screen;

  /** What «Άκου ξανά» says on each board: the line at the top, and the word or sentence it is about. */
  const instruction = useMemo((): Utterance[] => {
    const line = (text: string): Utterance => ({ kind: 'sentence', text });
    const word: Utterance = { kind: 'word', text: lesson.word };
    switch (screen) {
      case 'start':
        return [line(t('start.hello', { name: child.name.vocative })), word];
      case 'see':
        return [line(t('lesson.see.title')), line(draft.sentence)];
      case 'listen':
        return [line(t('lesson.listen.title'))];
      case 'find':
        return [line(t('lesson.find.title')), word];
      case 'join':
      case 'letters':
        return [line(t(`lesson.${screen}.title`))];
      case 'made':
        return [line(t('lesson.made.title')), word];
      case 'write':
        return [line(t(progress.write.mode === 'trace' ? 'lesson.write.trace' : 'lesson.write.cards', { word: lesson.word }))];
      case 'end':
        return [line(t('lesson.end.title')), line(t('lesson.end.bye', { name: child.name.vocative }))];
      default:
        return [line(t(`stages.${screen}`)), line(t('lesson.soon'))];
    }
  }, [screen, t, lesson.word, child.name.vocative, draft.sentence, progress.write.mode]);

  // Each board says its line once when the child arrives on it, after anything still being said.
  const announced = useRef<Screen | null>(null);
  useEffect(() => {
    if (announced.current === screen) return;
    announced.current = screen;
    // The word was said a moment ago, when its last letter was placed; arriving here does not say it twice.
    speaker.add(screen === 'made' ? instruction.slice(0, 1) : instruction);
  }, [screen, instruction, speaker]);

  const send = useCallback(
    (event: LessonEvent) => {
      if (WALKING.includes(event.type)) speaker.stop();
      actor.send(event);
    },
    [actor, speaker],
  );

  const position: BridgePosition =
    stage === null
      ? { at: screen === 'end' ? 'end' : 'start' }
      : stage === 'solve'
        ? { at: 'solve', step: { index: screen === 'made' ? SOLVE_STEPS.length + 1 : SOLVE_STEPS.indexOf(screen as (typeof SOLVE_STEPS)[number]) + 1, of: SOLVE_STEPS.length } }
        : { at: stage };

  const frame: Frame = {
    pkg,
    position,
    onGoTo: (to) => send({ type: 'GO_TO', stage: to }),
    onRepeat: () => speaker.say(instruction),
  };
  const after: Stage | 'end' = (stage && order[order.indexOf(stage) + 1]) || 'end';
  /** The stage after this one, once the child may walk on; null until then. */
  const next = stage && stageFinished(stage, progress, lesson) ? after : null;
  const onNext = () => send({ type: 'NEXT' });
  const onPlace = (tile: string, slot?: number) => send(slot === undefined ? { type: 'PLACE', tile } : { type: 'PLACE', tile, slot });

  switch (screen) {
    case 'start':
      return <StartBoard frame={frame} onStart={() => send({ type: 'START' })} />;
    case 'see':
      return <SeeBoard frame={frame} see={progress.see} next={next} onTouch={(word) => send({ type: 'TOUCH', word })} onNext={onNext} />;
    case 'listen':
      return <ListenBoard frame={frame} listen={progress.listen} next={next} onHear={(piece) => send({ type: 'HEAR', piece })} onNext={onNext} />;
    case 'find':
      return (
        <FindBoard
          frame={frame}
          solve={progress.solve}
          onChoose={(word) => send({ type: 'CHOOSE', word })}
          onSayWord={() => speaker.say([{ kind: 'word', text: lesson.word }])}
          onNext={onNext}
        />
      );
    case 'join':
    case 'letters':
      return <ArrangeBoard frame={frame} solve={progress.solve} step={screen} onPlace={onPlace} onNext={onNext} />;
    case 'made':
      return <MadeBoard frame={frame} next={after} onNext={onNext} />;
    case 'write':
      return (
        <WriteBoard
          frame={frame}
          write={progress.write}
          next={next}
          onTraced={(letters) => send({ type: 'TRACED', letters })}
          onErase={() => send({ type: 'ERASE' })}
          onPlace={onPlace}
          onNext={onNext}
        />
      );
    case 'end':
      return <EndBoard frame={frame} onClose={() => send({ type: 'CLOSE' })} />;
    default:
      return <SoonBoard frame={frame} stage={screen} next={after} onNext={onNext} />;
  }
}
