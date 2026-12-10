import { listenPieces, type ListenPiece, type ListenState, type Stage } from '@small-bridges/domain';
import { useTranslation } from 'react-i18next';
import { LessonObjectSvg } from '../scene/LessonObjectSvg';
import { Shrink } from '../ui/Shrink';
import { Tile } from '../ui/Tile';
import { Board, GoButton, Main, Side, type Frame } from './Board';
import styles from './board.module.css';

interface Props {
  frame: Frame;
  listen: ListenState;
  next: Stage | 'end' | null;
  onHear: (piece: string) => void;
  onNext: () => void;
}

/** Board P02, Ακούω: the word taken apart. Letters on top, syllables under them, the whole word at the bottom. */
export function ListenBoard({ frame, listen, next, onHear, onNext }: Props) {
  const { t } = useTranslation();
  const { lesson, object } = frame.pkg;
  const pieces = listenPieces(lesson);
  const card = (piece: ListenPiece) => (
    <Tile key={piece.id} kind={piece.kind} text={piece.text} state={listen.last === piece.id ? 'lit' : 'idle'} onPress={() => onHear(piece.id)} />
  );
  return (
    <Board name="listen" frame={frame}>
      <Side frame={frame} />
      <Main title={t('lesson.listen.title')}>
        <Shrink>
          <div className={styles.rows}>
            <div className={styles.row} role="group" aria-label={t('lesson.listen.letters')}>
              {lesson.syllables.map((_, syllable) => (
                <div key={syllable} className={styles.letterGroup}>
                  {pieces.filter((piece) => piece.kind === 'letter' && piece.syllable === syllable).map(card)}
                </div>
              ))}
            </div>
            <div className={styles.row} role="group" aria-label={t('lesson.listen.syllables')}>
              {pieces.filter((piece) => piece.kind === 'syllable').map(card)}
            </div>
            <div className={styles.wordRow}>
              {pieces.filter((piece) => piece.kind === 'word').map(card)}
              <LessonObjectSvg object={object} width={96} />
            </div>
          </div>
        </Shrink>
        {next && <GoButton to={next === 'end' ? undefined : next} onPress={onNext} />}
      </Main>
    </Board>
  );
}
