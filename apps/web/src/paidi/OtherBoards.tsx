import type { Stage } from '@small-bridges/domain';
import { useTranslation } from 'react-i18next';
import { LessonObjectSvg } from '../scene/LessonObjectSvg';
import { Tile } from '../ui/Tile';
import { PillButton } from '../ui/buttons';
import { Board, GoButton, Main, Side, type Frame } from './Board';
import styles from './board.module.css';

/**
 * A stage whose activities are not built yet (they arrive in the next
 * milestone). The plank is there and can be crossed, so the whole bridge can
 * be walked; the board says plainly that there is nothing to do on it.
 */
export function SoonBoard({ frame, stage, next, onNext }: { frame: Frame; stage: Stage; next: Stage | 'end'; onNext: () => void }) {
  const { t } = useTranslation();
  return (
    <Board name={stage} frame={frame}>
      <Side frame={frame} />
      <Main title={t(`stages.${stage}`)}>
        <p className={styles.soon}>{t('lesson.soon')}</p>
        <GoButton to={next === 'end' ? undefined : next} onPress={onNext} />
      </Main>
    </Board>
  );
}

/** Board P09: the lesson is over, said once and plainly. One button, which closes it. */
export function EndBoard({ frame, onClose }: { frame: Frame; onClose: () => void }) {
  const { t } = useTranslation();
  const { lesson, object, child } = frame.pkg;
  return (
    <Board name="end" frame={frame}>
      <Side frame={frame} />
      <div className={styles.right}>
        <h1 className={styles.greeting}>{t('lesson.end.title')}</h1>
        <div className={styles.lessonWord}>
          <LessonObjectSvg object={object} width={150} lift="high" />
          <Tile kind="title" text={lesson.word} />
        </div>
        <p className={styles.bye}>{t('lesson.end.bye', { name: child.name.vocative })}</p>
        <PillButton tone="quiet" onPress={onClose}>
          {t('lesson.end.close')}
        </PillButton>
      </div>
    </Board>
  );
}
