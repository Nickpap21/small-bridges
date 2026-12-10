import type { ReactNode } from 'react';
import styles from './PictureFrame.module.css';
import { cx } from './cx';

/** The paper frame the lesson picture sits in; the picture lies a little below the frame's surface. */
export function PictureFrame({ children, size = 'small' }: { children: ReactNode; size?: 'thumb' | 'small' | 'large' }) {
  return (
    <div className={cx(styles.frame, size !== 'small' && styles[size])}>
      <div className={styles.window}>{children}</div>
    </div>
  );
}

/** What the frame shows before the lesson starts: closed, with the child's mark on it. */
export function ClosedPicture({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={styles.closed} role="img" aria-label={label}>
      {children}
    </div>
  );
}
