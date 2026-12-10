import { KEY_ROWS, keyAt, type LessonObject, type Typing } from '@small-bridges/domain';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { LessonObjectSvg } from '../scene/LessonObjectSvg';
import { SchoolWord } from '../ui/SchoolWord';
import { Shrink } from '../ui/Shrink';
import { Tile } from '../ui/Tile';
import { Slot } from '../ui/Tray';
import { cx } from '../ui/cx';
import board from './board.module.css';
import styles from './Keys.module.css';

interface Props {
  typing: Typing;
  object: LessonObject;
  onKey: (key: string) => void;
}

/**
 * Writing the word with keys. The design draws no board for it; this one is
 * derived from P04b: the same places above, and under them the letters of a
 * Greek keyboard as small paper keys in a tray. A key that is not the next
 * letter lies low and pale until another key is pressed.
 */
export function Keys({ typing, object, onKey }: Props) {
  const { t } = useTranslation();

  useEffect(() => {
    const pressed = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      const key = keyAt(event.code);
      if (key) onKey(key);
    };
    window.addEventListener('keydown', pressed);
    return () => window.removeEventListener('keydown', pressed);
  }, [onKey]);

  return (
    <>
      <Shrink>
        <div className={board.prompt}>
          <LessonObjectSvg object={object} width={110} lift="high" />
          <div className={board.places} role="group" aria-label={t('lesson.places')}>
            {typing.targets.map((letter, index) => (
              <Slot key={index} size="letter" label={t('child.emptySlot')}>
                {index < typing.written && <Tile kind="placedLetter" text={letter} />}
              </Slot>
            ))}
          </div>
        </div>
      </Shrink>
      <div className={styles.keys} role="group" aria-label={t('lesson.write.keysLabel')}>
        {KEY_ROWS.map((row, index) => (
          <div key={index} className={styles.row}>
            {row.map((key) => (
              <button
                key={key}
                type="button"
                className={cx(styles.key, typing.sunk === key && styles.sunk)}
                data-key={key}
                data-state={typing.sunk === key ? 'sunk' : 'idle'}
                onClick={() => onKey(key)}
              >
                <SchoolWord text={key} size={34} />
              </button>
            ))}
          </div>
        ))}
      </div>
    </>
  );
}
