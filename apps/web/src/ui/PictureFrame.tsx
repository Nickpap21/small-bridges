import type { ReactNode } from 'react';
import styles from './PictureFrame.module.css';

/** The paper frame the lesson picture sits in; the picture lies a little below the frame's surface. */
export function PictureFrame({ children }: { children: ReactNode }) {
  return (
    <div className={styles.frame}>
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
