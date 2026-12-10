import { nameWithArticle, type BridgePosition, type LessonPackage, type Stage } from '@small-bridges/domain';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { tokenColour } from '../app/tablet';
import type { Speaker } from '../lesson-play/speaker';
import { SceneSvg } from '../scene/SceneSvg';
import { Bridge } from '../ui/Bridge';
import { Fit } from '../ui/Fit';
import { PictureFrame } from '../ui/PictureFrame';
import { TokenBadge } from '../ui/TokenBadge';
import { PillButton, RoundButton } from '../ui/buttons';
import styles from './board.module.css';

/** What every board of a lesson needs: the lesson, where the child is, and the two things they can always do. */
export interface Frame {
  pkg: LessonPackage;
  position: BridgePosition;
  /** Walk back to a plank already crossed. */
  onGoTo: (stage: Stage) => void;
  /** «Άκου ξανά»: say this board's instruction again. */
  onRepeat: () => void;
  /** The app's voice, for boards that play something themselves (the chant, the page of the book). */
  speaker: Speaker;
}

interface BoardProps {
  /** Which board this is, for the tests and for nothing else. */
  name: string;
  frame: Frame;
  children: ReactNode;
}

/** One screen of the lesson: the bridge on top, two columns below. Laid out once at 1180×820 and scaled as a whole. */
export function Board({ name, frame, children }: BoardProps) {
  const { pkg, position, onGoTo } = frame;
  return (
    <Fit width={1180} height={820} into="screen">
      <main className={styles.board} data-board={name}>
        <Bridge order={pkg.child.stageOrder} position={position} object={pkg.object} objectName={nameWithArticle(pkg.lesson)} onGoTo={onGoTo} />
        <div className={styles.columns}>{children}</div>
      </main>
    </Fit>
  );
}

/** The child's mark with their name. */
export function Badge({ frame }: { frame: Frame }) {
  const { child } = frame.pkg;
  return <TokenBadge shape={child.token} colour={tokenColour(child)} name={child.name.nominative} />;
}

/** «Άκου ξανά»: the board's instruction, said again. */
export function Repeat({ frame }: { frame: Frame }) {
  const { t } = useTranslation();
  return <RoundButton tone="voice" icon="speaker" label={t('child.repeatLabel')} caption={t('child.repeat')} onPress={frame.onRepeat} />;
}

/** The child's mark and the «Άκου ξανά» button, which are on every board. */
export function Anchors({ frame }: { frame: Frame }) {
  return (
    <>
      <Badge frame={frame} />
      <Repeat frame={frame} />
    </>
  );
}

/** The left column of most boards: the lesson's picture, small, with the child's mark and «Άκου ξανά» below it. */
export function Side({ frame }: { frame: Frame }) {
  const { draft, object } = frame.pkg;
  return (
    <div className={styles.left}>
      <PictureFrame>
        <SceneSvg scene={draft.scene} object={object} label={draft.description} />
      </PictureFrame>
      <Anchors frame={frame} />
    </div>
  );
}

/** The right column: what to do, said in one line, and the things to do it with. */
export function Main({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className={styles.main}>
      <h1 className={styles.heading}>{title}</h1>
      {children}
    </div>
  );
}

/**
 * The one way forward. It appears when the child has finished what is on the
 * board, and nothing moves on until they press it.
 */
export function GoButton({ to, onPress }: { to?: Stage | undefined; onPress: () => void }) {
  const { t } = useTranslation();
  return (
    <PillButton tone="go" size="step" icon="arrow" onPress={onPress}>
      {to ? t('lesson.goTo', { stage: t(`stages.${to}`) }) : t('lesson.go')}
    </PillButton>
  );
}
