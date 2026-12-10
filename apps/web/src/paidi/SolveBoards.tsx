import { findChoices, solveStepSolved, type SolveState, type SolveStep, type Stage } from '@small-bridges/domain';
import { useTranslation } from 'react-i18next';
import { LessonObjectSvg } from '../scene/LessonObjectSvg';
import { Shrink } from '../ui/Shrink';
import { Tile } from '../ui/Tile';
import { Tray } from '../ui/Tray';
import { RoundButton } from '../ui/buttons';
import { Arrange } from './Arrange';
import { Board, GoButton, Main, Side, type Frame } from './Board';
import styles from './board.module.css';

interface StepProps {
  frame: Frame;
  solve: SolveState;
  onNext: () => void;
}

const WORD_TILTS = [-2, 1, -1];

/** Boards P03a and P03b, «Βρες τη λέξη»: three word cards, one of them the lesson's word. */
export function FindBoard({ frame, solve, onNext, onChoose, onSayWord }: StepProps & { onChoose: (word: string) => void; onSayWord: () => void }) {
  const { t } = useTranslation();
  const { lesson, object } = frame.pkg;
  const { found, sunk } = solve.find;
  return (
    <Board name="find" frame={frame}>
      <Side frame={frame} />
      <Main title={t('lesson.find.title')}>
        <div className={styles.prompt}>
          <LessonObjectSvg object={object} width={150} lift="high" />
          <RoundButton tone="paper" icon="speaker" label={t('lesson.find.sayWord')} onPress={onSayWord} />
        </div>
        <Shrink>
          <Tray gap={16}>
            {findChoices(lesson).map((word, index) => (
              <Tile
                key={word}
                kind="looseWord"
                text={word}
                tilt={WORD_TILTS[index % WORD_TILTS.length] ?? 0}
                state={found && word === lesson.word ? 'lit' : sunk.includes(word) ? 'sunk' : 'idle'}
                onPress={() => onChoose(word)}
              />
            ))}
          </Tray>
        </Shrink>
        {found && <GoButton onPress={onNext} />}
      </Main>
    </Board>
  );
}

/** Boards P03c and P03d: the syllables, then the letters, put in order by tapping or carrying. */
export function ArrangeBoard({ frame, solve, step, onNext, onPlace }: StepProps & { step: Exclude<SolveStep, 'find'>; onPlace: (tile: string, slot?: number) => void }) {
  const { t } = useTranslation();
  return (
    <Board name={step} frame={frame}>
      <Side frame={frame} />
      <Main title={t(`lesson.${step}.title`)}>
        <Arrange arrangement={solve[step]} look={step === 'join' ? 'syllables' : 'letters'} object={frame.pkg.object} onPlace={onPlace} />
        {solveStepSolved(step, solve) && <GoButton onPress={onNext} />}
      </Main>
    </Board>
  );
}

/** Board P03e: the word, made. A plain statement, and the way on. */
export function MadeBoard({ frame, next, onNext }: { frame: Frame; next: Stage | 'end'; onNext: () => void }) {
  const { t } = useTranslation();
  const { lesson, object } = frame.pkg;
  return (
    <Board name="made" frame={frame}>
      <Side frame={frame} />
      <Main title={t('lesson.made.title')}>
        <Shrink>
          <div className={styles.madeRow}>
            <Tile kind="made" text={lesson.word} />
            <LessonObjectSvg object={object} width={150} lift="high" />
          </div>
        </Shrink>
        <GoButton to={next === 'end' ? undefined : next} onPress={onNext} />
      </Main>
    </Board>
  );
}
