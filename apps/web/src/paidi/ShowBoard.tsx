import { useTranslation } from 'react-i18next';
import { SceneSvg } from '../scene/SceneSvg';
import { PictureFrame } from '../ui/PictureFrame';
import { TokenMark } from '../ui/TokenMark';
import { PillButton } from '../ui/buttons';
import { cx } from '../ui/cx';
import { tokenColour } from '../app/tablet';
import { Anchors, Board, type Frame } from './Board';
import styles from './board.module.css';

/** One side of the open curtain, as drawn on board P08: a darker fold behind a lighter one. */
function Curtain({ side }: { side: 'left' | 'right' }) {
  return (
    <svg className={cx(styles.curtain, styles[`curtain-${side}`])} viewBox="0 0 70 424" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 0h62c-10 70 6 140-8 212s10 142-6 212H0z" fill="var(--terracotta-deep)" />
      <path d="M0 0h40c-8 70 4 140-6 212s8 142-4 212H0z" fill="var(--terracotta)" />
    </svg>
  );
}

/**
 * Board P08, Δείχνω: the picture as a small stage, for showing to someone
 * in the room. The child says the caption, or has the app say it. «Το
 * έδειξα» ends the lesson; nothing checks what was shown or to whom.
 */
export function ShowBoard({ frame, onSayAloud, onShown }: { frame: Frame; onSayAloud: () => void; onShown: () => void }) {
  const { t } = useTranslation();
  const { draft, object, child } = frame.pkg;
  return (
    <Board name="show" frame={frame}>
      <div className={styles.pictureColumn}>
        <PictureFrame size="large">
          <SceneSvg scene={draft.scene} object={object} label={t('lesson.show.stage', { description: draft.description })} />
          <Curtain side="left" />
          <Curtain side="right" />
          <p className={styles.band} lang="el">
            <span className={styles.bandTag}>{draft.caption.tag}</span>
            <span className={styles.bandText}>{draft.caption.text}</span>
          </p>
        </PictureFrame>
        <p className={styles.presenter}>
          <TokenMark shape={child.token} colour={tokenColour(child)} size={36} />
          {t('lesson.show.presenter', { article: child.name.article, name: child.name.nominative })}
        </p>
      </div>
      <div className={styles.wordColumn}>
        <h1 className={styles.heading}>{t('lesson.show.title')}</h1>
        <PillButton tone="go" size="medium" icon="mic" wide onPress={onSayAloud}>
          {t('lesson.show.sayAloud')}
        </PillButton>
        <PillButton tone="quiet" size="small" icon="check" wide onPress={onShown}>
          {t('lesson.show.shown')}
        </PillButton>
        <div className={styles.anchors}>
          <Anchors frame={frame} />
        </div>
      </div>
    </Board>
  );
}
