import { useTranslation } from 'react-i18next';
import { LessonObjectSvg } from '../scene/LessonObjectSvg';
import { Shrink } from '../ui/Shrink';
import { Tile } from '../ui/Tile';
import { PillButton } from '../ui/buttons';
import { Board, Side, type Frame } from './Board';
import styles from './board.module.css';

/** Board P09: the lesson is over, said once and plainly. One button, which closes it. */
export function EndBoard({ frame, onClose }: { frame: Frame; onClose: () => void }) {
  const { t } = useTranslation();
  const { lesson, object, child } = frame.pkg;
  return (
    <Board name="end" frame={frame}>
      <Side frame={frame} />
      <div className={styles.right}>
        <h1 className={styles.greeting}>{t('lesson.end.title')}</h1>
        <Shrink>
          <div className={styles.lessonWord}>
            <LessonObjectSvg object={object} width={150} lift="high" />
            <Tile kind="title" text={lesson.word} />
          </div>
        </Shrink>
        <p className={styles.bye}>{t('lesson.end.bye', { name: child.name.vocative })}</p>
        <PillButton tone="quiet" onPress={onClose}>
          {t('lesson.end.close')}
        </PillButton>
      </div>
    </Board>
  );
}
