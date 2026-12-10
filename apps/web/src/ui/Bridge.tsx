import { bridgeView, type BridgePosition, type LessonObject, type Stage } from '@small-bridges/domain';
import { useTranslation } from 'react-i18next';
import { LessonObjectSvg } from '../scene/LessonObjectSvg';
import styles from './Bridge.module.css';
import { Icon } from './Icon';
import { cx } from './cx';

interface Props {
  order: readonly Stage[];
  position: BridgePosition;
  object: LessonObject;
  /** The object with its article, as a sentence would start: «Το παπί». */
  objectName: string;
  /** With a handler, a plank the child has crossed can be touched to walk back to it. */
  onGoTo?: (stage: Stage) => void;
}

/**
 * The lesson as a bridge: one plank per stage, in this child's order. The
 * lesson object stands where the child is, so "how far along am I" is always
 * answered by looking up.
 */
export function Bridge({ order, position, object, objectName, onGoTo }: Props) {
  const { t } = useTranslation();
  const view = bridgeView(order, position);
  const atStart = view.objectOn === 'start';
  const atEnd = view.objectOn === 'end';
  const here = <span className="visually-hidden">{t(atEnd ? 'bridge.objectAcross' : 'bridge.objectHere', { object: objectName })}</span>;
  const walker = <LessonObjectSvg object={object} width={74} className={styles.walker} />;

  return (
    <ol className={styles.bridge} aria-label={t('bridge.label')}>
      <li className={styles.bank} aria-current={atStart ? 'step' : undefined} aria-hidden={atStart ? undefined : true}>
        {atStart && walker}
        <div className={cx(styles.bankBlock, styles.bankStart)} />
        <span className={styles.noLabel}>{atStart && here}</span>
      </li>
      {view.planks.map((plank) => {
        const drawing = (
          <>
            <Icon name={plank.stage} size={plank.steps.length > 0 ? 26 : 28} />
            {plank.steps.length > 0 && (
              <span className={styles.steps} aria-hidden="true">
                {plank.steps.map((step, index) => (
                  <span key={index} className={cx(styles.step, styles[`step-${step}`])} />
                ))}
              </span>
            )}
          </>
        );
        const back = onGoTo && plank.state === 'crossed' && position.at !== 'end';
        return (
          <li key={plank.stage} className={styles.item} aria-current={plank.state === 'current' ? 'step' : undefined} data-state={plank.state}>
            {plank.state === 'current' && walker}
            {back ? (
              <button
                type="button"
                className={cx(styles.plank, styles.crossed, styles.back)}
                aria-label={t('bridge.goBack', { stage: t(`stages.${plank.stage}`) })}
                onClick={() => onGoTo(plank.stage)}
              >
                {drawing}
              </button>
            ) : (
              <div className={cx(styles.plank, styles[plank.state])}>{drawing}</div>
            )}
            <span className={styles.label}>
              {t(`stages.${plank.stage}`)}
              {plank.state === 'current' && here}
              {position.at === plank.stage && position.step && position.step.index <= position.step.of && (
                <span className="visually-hidden">{t('bridge.step', { index: position.step.index, of: position.step.of })}</span>
              )}
            </span>
          </li>
        );
      })}
      <li className={cx(styles.bank, atEnd && styles.bankArrived)} aria-current={atEnd ? 'step' : undefined} aria-hidden={atEnd ? undefined : true}>
        {atEnd ? (
          walker
        ) : (
          <svg className={styles.flag} width="40" height="44" viewBox="0 0 40 44" aria-hidden="true">
            <rect x="10" y="2" width="4" height="40" rx="2" fill="var(--ink)" />
            <path d="M14 4l20 8-20 8z" fill="var(--terracotta)" />
          </svg>
        )}
        <div className={cx(styles.bankBlock, styles.bankEnd)} />
        <span className={styles.noLabel}>{atEnd && here}</span>
      </li>
    </ol>
  );
}
