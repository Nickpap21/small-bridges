import { hidingPlace, nameWithArticle, type PlayState, type Stage } from '@small-bridges/domain';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { PictureFrame } from '../ui/PictureFrame';
import { Tile } from '../ui/Tile';
import { Slot } from '../ui/Tray';
import { Anchors, Board, GoButton, type Frame } from './Board';
import { TouchPicture } from './TouchPicture';
import styles from './board.module.css';

interface Props {
  frame: Frame;
  play: PlayState;
  /** The stage after this one, once the lesson object has been found. */
  next: Stage | 'end' | null;
  onTouch: (word: string) => void;
  onNext: () => void;
}

/**
 * Board P07, Παίζω: the lesson object has hidden in its own picture and
 * peeks out. Things lift when touched and say their word. There is no wrong
 * place to look and nothing counts the looking.
 */
export function PlayBoard({ frame, play, next, onTouch, onNext }: Props) {
  const { t } = useTranslation();
  const { draft, object, lesson } = frame.pkg;
  const place = useMemo(() => hidingPlace(draft.scene, object), [draft.scene, object]);
  const name = nameWithArticle(lesson);
  // The card holds the word of the thing that is lifted; once the lesson object is found and nothing is lifted, its word.
  const last = play.lifted ?? (play.found ? lesson.word : null);
  const description = `${draft.description} ${t(play.found ? 'lesson.play.found' : 'lesson.play.hidden', { object: name })}`;
  return (
    <Board name="play" frame={frame}>
      <div className={styles.pictureColumn}>
        <PictureFrame size="large">
          <TouchPicture
            scene={draft.scene}
            object={object}
            word={lesson.word}
            description={description}
            last={last}
            onTouch={onTouch}
            hiding={{ ...place, found: play.found }}
            lifted={play.lifted}
          />
        </PictureFrame>
      </div>
      <div className={styles.wordColumn}>
        <h1 className={styles.heading}>{t('lesson.play.title', { object: `${lesson.article} ${lesson.word}` })}</h1>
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
