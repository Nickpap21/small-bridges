import type { TokenShape } from '@small-bridges/domain';
import styles from './TokenBadge.module.css';
import { TokenMark } from './TokenMark';

/** The child's mark and name: "this tablet is set up for you". */
export function TokenBadge({ shape, colour, name }: { shape: TokenShape; colour: string; name: string }) {
  return (
    <div className={styles.badge}>
      <TokenMark shape={shape} colour={colour} />
      <span className={styles.name}>{name}</span>
    </div>
  );
}
