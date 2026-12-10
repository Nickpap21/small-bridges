import type { SeeState, Stage } from '@small-bridges/domain';
import { useTranslation } from 'react-i18next';
import { PictureFrame } from '../ui/PictureFrame';
import { Tile } from '../ui/Tile';
import { Slot } from '../ui/Tray';
import { Anchors, Board, GoButton, type Frame } from './Board';
import { TouchPicture } from './TouchPicture';
import styles from './board.module.css';

interface Props {
  frame: Frame;
  see: SeeState;
  /** The stage after this one, once this one is finished. */
  next: Stage | 'end' | null;
  onTouch: (word: string) => void;
  onNext: () => void;
}

/** The sentence with the lesson word marked: «Το [παπί] κρατά μια ομπρέλα.» */
function Sentence({ text, word }: { text: string; word: string }) {
  const at = new RegExp(`(?<![\\p{L}\\p{M}])${word}(?![\\p{L}\\p{M}])`, 'u').exec(text);
  if (!at) return <>{text}</>;
  return (
    <>
      {text.slice(0, at.index)}
      <mark className={styles.mark}>{word}</mark>
      {text.slice(at.index + word.length)}
    </>
  );
}

/** Board P01, Βλέπω: the picture, large. Touching a thing shows its word and says it. */
export function SeeBoard({ frame, see, next, onTouch, onNext }: Props) {
  const { t } = useTranslation();
  const { draft, object, lesson } = frame.pkg;
  const last = see.last;
  return (
    <Board name="see" frame={frame}>
      <div className={styles.pictureColumn}>
        <PictureFrame size="large">
          <TouchPicture scene={draft.scene} object={object} word={lesson.word} description={draft.description} last={last} onTouch={onTouch} />
        </PictureFrame>
        <p className={styles.sentence} lang="el">
          <Sentence text={draft.sentence} word={lesson.word} />
        </p>
      </div>
      <div className={styles.wordColumn}>
        <h1 className={styles.heading}>{t('lesson.see.title')}</h1>
        <Slot size="word" label={t('lesson.see.noWord')}>
          {last !== null && <Tile kind="named" text={last} onPress={() => onTouch(last)} />}
        </Slot>
        {next && <GoButton to={next === 'end' ? undefined : next} onPress={onNext} />}
        <div className={styles.anchors}>
          <Anchors frame={frame} />
        </div>
      </div>
    </Board>
  );
}
