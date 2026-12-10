import { useTranslation } from 'react-i18next';
import { demoChild, demoLesson } from '../app/demo';
import { LessonObjectSvg } from '../scene/LessonObjectSvg';
import { Bridge } from '../ui/Bridge';
import { Fit } from '../ui/Fit';
import { ClosedPicture, PictureFrame } from '../ui/PictureFrame';
import { Tile } from '../ui/Tile';
import { TokenBadge } from '../ui/TokenBadge';
import { TokenMark } from '../ui/TokenMark';
import { PillButton, RoundButton } from '../ui/buttons';
import styles from './board.module.css';

/** Board G-P00: the child sees whose lesson this is, what it is about, and one way forward. */
export function StartScreen() {
  const { t } = useTranslation();
  const child = demoChild;
  const lesson = demoLesson;
  return (
    <Fit width={1180} height={820} into="screen">
      <main className={styles.board}>
        <Bridge order={child.stageOrder} position={{ at: 'start' }} object={lesson.object} objectName={lesson.objectName} />
        <div className={styles.columns}>
          <div className={styles.left}>
            <PictureFrame>
              <ClosedPicture label={t('child.pictureClosed')}>
                <TokenMark shape={child.token.shape} colour="var(--kraft-pin)" size={76} />
              </ClosedPicture>
            </PictureFrame>
            <TokenBadge shape={child.token.shape} colour={child.token.colour} name={child.name.nominative} />
            <RoundButton tone="voice" icon="speaker" label={t('child.repeatLabel')} caption={t('child.repeat')} />
          </div>
          <div className={styles.right}>
            <h1 className={styles.greeting}>{t('start.hello', { name: child.name.vocative })}</h1>
            <div className={styles.lessonWord}>
              <LessonObjectSvg object={lesson.object} width={170} lift="high" />
              <Tile kind="title" text={lesson.word} />
            </div>
            <PillButton tone="go" size="large" icon="arrow">
              {t('start.go')}
            </PillButton>
          </div>
        </div>
      </main>
    </Fit>
  );
}
