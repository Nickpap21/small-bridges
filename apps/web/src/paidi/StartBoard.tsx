import { useTranslation } from 'react-i18next';
import { LessonObjectSvg } from '../scene/LessonObjectSvg';
import { ClosedPicture, PictureFrame } from '../ui/PictureFrame';
import { Shrink } from '../ui/Shrink';
import { Tile } from '../ui/Tile';
import { TokenMark } from '../ui/TokenMark';
import { PillButton } from '../ui/buttons';
import { Anchors, Board, type Frame } from './Board';
import styles from './board.module.css';

/** Board P00: the child sees whose lesson this is, what it is about, and one way forward. */
export function StartBoard({ frame, onStart }: { frame: Frame; onStart: () => void }) {
  const { t } = useTranslation();
  const { child, lesson, object } = frame.pkg;
  return (
    <Board name="start" frame={frame}>
      <div className={styles.left}>
        <PictureFrame>
          <ClosedPicture label={t('child.pictureClosed')}>
            <TokenMark shape={child.token} colour="var(--kraft-pin)" size={76} />
          </ClosedPicture>
        </PictureFrame>
        <Anchors frame={frame} />
      </div>
      <div className={styles.right}>
        <h1 className={styles.greeting}>{t('start.hello', { name: child.name.vocative })}</h1>
        <Shrink>
          <div className={styles.lessonWord}>
            <LessonObjectSvg object={object} width={170} lift="high" />
            <Tile kind="title" text={lesson.word} />
          </div>
        </Shrink>
        <PillButton tone="go" size="large" icon="arrow" onPress={onStart}>
          {t('start.go')}
        </PillButton>
      </div>
    </Board>
  );
}
