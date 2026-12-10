import { MAKE_ACTIVITIES, SOLVE_STEPS, readLines, readTurn, stageFinished, type BridgePosition, type LessonPackage, type MakeActivity, type Stage, type Utterance } from '@small-bridges/domain';
import { useActorRef, useSelector } from '@xstate/react';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { SnapshotFrom, StateValue } from 'xstate';
import type { LessonEvent, LessonMachine } from '../lesson-play/machine';
import { familyVoice } from '../lesson-play/speaker';
import type { Frame } from './Board';
import { ListenBoard } from './ListenBoard';
import { ChooseBoard, ColourBoard, PuzzleBoard, SongBoard } from './MakeBoards';
import { EndBoard } from './OtherBoards';
import { PlayBoard } from './PlayBoard';
import { BookBoard, TogetherBoard } from './ReadBoards';
import { SeeBoard } from './SeeBoard';
import { ShowBoard } from './ShowBoard';
import { ArrangeBoard, FindBoard, MadeBoard } from './SolveBoards';
import { StartBoard } from './StartBoard';
import { WriteBoard } from './WriteBoard';

interface Props {
  pkg: LessonPackage;
  machine: LessonMachine;
  /** The child's saved place, already checked. */
  saved: SnapshotFrom<LessonMachine> | undefined;
  /** The guardian's recorded clips this lesson names, by the key of what each says. Empty when there are none. */
  sounds: ReadonlyMap<string, Blob>;
  onSave: (snapshot: unknown) => void;
}

/** The board on screen: a stage, or a step inside Λύνω, Φτιάχνω or Διαβάζω. */
type Screen = 'start' | 'end' | 'see' | 'listen' | 'write' | 'play' | 'show' | SolveScreen | MakeScreen | ReadScreen;
type SolveScreen = 'find' | 'join' | 'letters' | 'made';
type MakeScreen = 'choose' | MakeActivity;
type ReadScreen = 'book' | 'together';

const STAGE_OF: Record<SolveScreen | MakeScreen | ReadScreen, Stage> = {
  find: 'solve',
  join: 'solve',
  letters: 'solve',
  made: 'solve',
  choose: 'make',
  colouring: 'make',
  puzzle: 'make',
  song: 'make',
  book: 'read',
  together: 'read',
};

function screenOf(value: StateValue, choice: MakeActivity | null): Screen {
  if (value === 'make') return choice ?? 'choose';
  if (typeof value === 'string') return value as Screen;
  if ('read' in value) return value.read === 'together' ? 'together' : 'book';
  const step = value.solve;
  return step === 'done' ? 'made' : step === 'join' || step === 'letters' ? step : 'find';
}

/** Events with which the child walks or changes what is on the table. Whatever was being said stops then. */
const WALKING: readonly LessonEvent['type'][] = ['START', 'NEXT', 'GO_TO', 'CLOSE', 'PICK', 'OTHER'];

/**
 * Plays one lesson. It shows the board for the state the machine is in,
 * passes on what the child does, says what the machine asks to be said, and
 * saves the child's place after every step.
 */
export function LessonPlayer({ pkg, machine, saved, sounds, onSave }: Props) {
  const { t } = useTranslation();
  const actor = useActorRef(machine, saved ? { snapshot: saved } : {});
  const value = useSelector(actor, (snapshot) => snapshot.value);
  const progress = useSelector(actor, (snapshot) => snapshot.context.progress);
  // Where the guardian recorded a letter, a syllable or a word, the child hears them; the device says the rest.
  const speaker = useMemo(() => familyVoice(pkg.child.sound, sounds), [pkg.child.sound, sounds]);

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
  const screen = screenOf(value, progress.make.choice);
  const stage: Stage | null = screen === 'start' || screen === 'end' ? null : screen in STAGE_OF ? STAGE_OF[screen as keyof typeof STAGE_OF] : (screen as Stage);
  const lines = useMemo(() => readLines(lesson), [lesson]);
  const turn = readTurn(progress.read);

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
      case 'choose':
        return [line(t('lesson.make.title')), ...MAKE_ACTIVITIES.map((activity) => line(t(`lesson.make.${activity}`)))];
      case 'colouring':
      case 'puzzle':
        return [line(t(`lesson.${screen}.title`))];
      case 'song':
        return [line(lesson.genitive ? t('lesson.song.title', { of: lesson.genitive }) : t('lesson.song.titleBare'))];
      case 'book':
        return [line(t('lesson.read.listenTitle')), ...(lesson.pages ? [line(t('lesson.read.openAt', { page: lesson.pages.from }))] : [])];
      case 'together': {
        // The app says whose turn it is to read; it reads the line itself only when asked again.
        const current = turn === null ? undefined : lines[turn];
        return [line(t('lesson.read.togetherTitle')), ...(current ? [line(current.text)] : [])];
      }
      case 'play':
        return [line(t('lesson.play.title', { object: `${lesson.article} ${lesson.word}` }))];
      case 'show':
        return [line(t('lesson.show.title'))];
      case 'end':
        return [line(t('lesson.end.title')), line(t('lesson.end.bye', { name: child.name.vocative }))];
    }
  }, [screen, t, lesson, lines, turn, child.name.vocative, draft.sentence, progress.write.mode]);

  // Each board says its line once when the child arrives on it, after anything still being said.
  const announced = useRef<Screen | null>(null);
  useEffect(() => {
    if (announced.current === screen) return;
    announced.current = screen;
    // The word was said a moment ago, when its last letter was placed; arriving here does not say it twice.
    // Reading in turns starts with its one line of instruction; the first line to read is the grown-up's to say.
    speaker.add(screen === 'made' || screen === 'together' ? instruction.slice(0, 1) : instruction);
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
        : stage === 'make'
          ? { at: 'make', step: { index: screen === 'choose' ? 1 : 2, of: 2 } }
          : stage === 'read' && lines.length > 0
            ? { at: 'read', step: { index: screen === 'book' ? 1 : 2, of: 2 } }
            : { at: stage };

  const frame: Frame = {
    pkg,
    position,
    onGoTo: (to) => send({ type: 'GO_TO', stage: to }),
    onRepeat: () => speaker.say(instruction),
    speaker,
  };
  const after: Stage | 'end' = (stage && order[order.indexOf(stage) + 1]) || 'end';
  /** The stage after this one, once the child may walk on; null until then. */
  const next = stage && stageFinished(stage, progress, lesson) ? after : null;
  const onNext = () => send({ type: 'NEXT' });
  const onOther = () => send({ type: 'OTHER' });
  const onPlace = (tile: string, slot?: number) => send(slot === undefined ? { type: 'PLACE', tile } : { type: 'PLACE', tile, slot });
  const onKey = (key: string) => send({ type: 'KEY', key });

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
          onKey={onKey}
          onNext={onNext}
        />
      );
    case 'choose':
      return <ChooseBoard frame={frame} next={next} onPick={(activity) => send({ type: 'PICK', activity })} onNext={onNext} />;
    case 'colouring':
      return (
        <ColourBoard
          frame={frame}
          colouring={progress.make.colouring}
          next={next}
          onPot={(colour) => send({ type: 'POT', colour })}
          onPaint={(region) => send({ type: 'PAINT', region })}
          onWipe={() => send({ type: 'WIPE' })}
          onSayWord={() => speaker.say([{ kind: 'word', text: lesson.word }])}
          onOther={onOther}
          onNext={onNext}
        />
      );
    case 'puzzle':
      return (
        <PuzzleBoard
          frame={frame}
          puzzle={progress.make.puzzle}
          next={next}
          onFit={(piece, slot) => send(slot === undefined ? { type: 'FIT', piece } : { type: 'FIT', piece, slot })}
          onOther={onOther}
          onNext={onNext}
        />
      );
    case 'song':
      return <SongBoard frame={frame} next={next} onSung={() => send({ type: 'SUNG' })} onOther={onOther} onNext={onNext} />;
    case 'book':
      return <BookBoard frame={frame} read={progress.read} onHeard={() => send({ type: 'PAGE_HEARD' })} onNext={onNext} />;
    case 'together':
      return <TogetherBoard frame={frame} read={progress.read} next={next} onRead={(index) => send({ type: 'LINE_READ', line: index })} onNext={onNext} />;
    case 'play':
      return <PlayBoard frame={frame} play={progress.play} next={next} onTouch={(word) => send({ type: 'TOUCH', word })} onNext={onNext} />;
    case 'show':
      return <ShowBoard frame={frame} onSayAloud={() => speaker.say([{ kind: 'sentence', text: draft.caption.text }])} onShown={onNext} />;
    case 'end':
      return <EndBoard frame={frame} onClose={() => send({ type: 'CLOSE' })} />;
  }
}
