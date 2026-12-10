import { moveStage, type MovableStage } from '@small-bridges/domain';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useTablet } from '../app/tablet';
import { Icon } from '../ui/Icon';
import { FlowShell } from '../ui/notebook';
import { CHILD_PATH } from './ChildName';
import styles from './pages.module.css';

/**
 * The order of the planks for this child. The design draws no page for it;
 * the behaviour is the prototype's: each step moves one place up or down,
 * and «Δείχνω» is always the last. A change is kept at once, like every
 * other choice on «Το παιδί».
 */
export function StageOrder() {
  const { t } = useTranslation();
  const { child, changeChild } = useTablet();
  const list = useRef<HTMLOListElement>(null);
  // After a move the same button of the same step keeps the focus, so it can be pressed again.
  const moved = useRef<{ stage: MovableStage; by: -1 | 1 } | null>(null);

  useEffect(() => {
    const last = moved.current;
    if (!last) return;
    moved.current = null;
    const row = list.current?.querySelector(`[data-stage="${last.stage}"]`);
    const same = row?.querySelector<HTMLButtonElement>(`button[data-by="${last.by}"]`);
    const other = row?.querySelector<HTMLButtonElement>(`button[data-by="${-last.by}"]`);
    (same && !same.disabled ? same : other)?.focus();
  });

  const movable = child.stageOrder.slice(0, -1) as MovableStage[];
  const move = (stage: MovableStage, by: -1 | 1) => {
    moved.current = { stage, by };
    changeChild({ stageOrder: moveStage(child.stageOrder, stage, by) });
  };

  return (
    <div className={styles.desk}>
      <FlowShell title={t('order.cover')} back={CHILD_PATH} backLabel={t('prepare.back')}>
        <h1 className={styles.title}>{t(`order.title.${child.name.article}`, { name: child.name.nominative })}</h1>
        <ol className={styles.order} ref={list}>
          {movable.map((stage, index) => (
            <li key={stage} className={styles.orderRow} data-stage={stage}>
              <span className={styles.orderNumber} aria-hidden="true">
                {index + 1}
              </span>
              <span className={styles.orderLabel}>{t(`stages.${stage}`)}</span>
              <button type="button" className={styles.orderMove} data-by={-1} disabled={index === 0} aria-label={t('order.earlier', { stage: t(`stages.${stage}`) })} onClick={() => move(stage, -1)}>
                <span className={styles.up}>
                  <Icon name="chevron" size={22} />
                </span>
              </button>
              <button
                type="button"
                className={styles.orderMove}
                data-by={1}
                disabled={index === movable.length - 1}
                aria-label={t('order.later', { stage: t(`stages.${stage}`) })}
                onClick={() => move(stage, 1)}
              >
                <span className={styles.down}>
                  <Icon name="chevron" size={22} />
                </span>
              </button>
            </li>
          ))}
          <li className={styles.orderRow} data-stage="show">
            <span className={styles.orderNumber} aria-hidden="true">
              {movable.length + 1}
            </span>
            <span className={styles.orderLabel}>{t('stages.show')}</span>
            <span className={styles.orderFixed}>{t('order.alwaysLast')}</span>
          </li>
        </ol>
        <p className={styles.hint}>{t('order.note')}</p>
      </FlowShell>
    </div>
  );
}
