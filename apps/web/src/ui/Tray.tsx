import type { ReactNode } from 'react';
import styles from './Tray.module.css';

/** The shallow tray that cards to choose from lie in. */
export function Tray({ children }: { children: ReactNode }) {
  return <div className={styles.tray}>{children}</div>;
}

/** An empty place cut into the desk, waiting for a card. */
export function Slot({ label, children }: { label: string; children?: ReactNode }) {
  return (
    <div className={styles.slot} {...(children ? {} : { role: 'img', 'aria-label': label })}>
      {children}
    </div>
  );
}
