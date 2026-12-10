import type { Stage, WriteState } from '@small-bridges/domain';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LessonObjectSvg } from '../scene/LessonObjectSvg';
import { Icon } from '../ui/Icon';
import { Arrange } from './Arrange';
import { Board, GoButton, Main, Side, type Frame } from './Board';
import { Keys } from './Keys';
import { TraceCard } from './TraceCard';
import styles from './board.module.css';

interface Props {
  frame: Frame;
  write: WriteState;
  next: Stage | 'end' | null;
  onTraced: (letters: boolean[]) => void;
  onErase: () => void;
  onPlace: (tile: string, slot?: number) => void;
  onKey: (key: string) => void;
  onNext: () => void;
}

/** Boards P04a and P04b, and the board for keys that follows them. Γράφω: the same word, written the way this child writes. */
export function WriteBoard({ frame, write, next, onTraced, onErase, onPlace, onKey, onNext }: Props) {
  const { t } = useTranslation();
  const { lesson, object } = frame.pkg;
  // «Σβήσε» swaps the card for a clean one.
  const [card, setCard] = useState(0);
  const go = next && <GoButton to={next === 'end' ? undefined : next} onPress={onNext} />;

  if (write.mode === 'cards') {
    return (
      <Board name="write-cards" frame={frame}>
        <Side frame={frame} />
        <Main title={t('lesson.write.cards', { word: lesson.word })}>
          <Arrange arrangement={write.cards} look="writing" object={object} onPlace={onPlace} />
          {go}
        </Main>
      </Board>
    );
  }

  if (write.mode === 'keyboard') {
    return (
      <Board name="write-keys" frame={frame}>
        <Side frame={frame} />
        <Main title={t('lesson.write.keys', { word: lesson.word })}>
          <Keys typing={write.keys} object={object} onKey={onKey} />
          {go}
        </Main>
      </Board>
    );
  }

  return (
    <Board name="write-trace" frame={frame}>
      <Side frame={frame} />
      <Main title={t('lesson.write.trace', { word: lesson.word })}>
        <TraceCard key={card} word={lesson.word} written={write.written} onTraced={onTraced} />
        <div className={styles.prompt}>
          <LessonObjectSvg object={object} width={110} lift="high" />
          <button
            type="button"
            className={styles.erase}
            onClick={() => {
              setCard((count) => count + 1);
              onErase();
            }}
          >
            {t('lesson.write.erase')}
            <Icon name="eraser" size={26} />
          </button>
        </div>
        {go}
      </Main>
    </Board>
  );
}
