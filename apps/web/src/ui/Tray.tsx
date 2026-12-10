import type { ReactNode } from 'react';
import styles from './Tray.module.css';
import { cx } from './cx';

/** The shallow tray that cards to choose from lie in. `gap` is the space between cards, in CSS pixels. */
export function Tray({ children, gap = 22 }: { children: ReactNode; gap?: number }) {
  return (
    <div className={styles.tray} style={{ gap }}>
      {children}
    </div>
  );
}

interface SlotProps {
  /** What a screen reader says while the place is empty. */
  label: string;
  size?: 'syllable' | 'letter' | 'word';
  /** Which place this is, counted from 0, when cards can be dropped on it. */
  index?: number;
  children?: ReactNode;
}

/** An empty place cut into the desk, waiting for a card. */
export function Slot({ label, size = 'syllable', index, children }: SlotProps) {
  return (
    <div className={cx(styles.slot, styles[`slot-${size}`])} data-slot={index} {...(children ? {} : { role: 'img', 'aria-label': label })}>
      {children}
    </div>
  );
}
