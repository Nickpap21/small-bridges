import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';
import styles from './buttons.module.css';
import { cx } from './cx';

interface RoundProps {
  icon: IconName;
  /** What the button does, for screen readers and for the visible caption. */
  label: string;
  /** `voice` is the big terracotta "say it again" button; `paper` is the smaller one next to a word. */
  tone: 'voice' | 'paper';
  /** Show the label next to the button instead of only announcing it. */
  caption?: string;
  onPress?: () => void;
}

export function RoundButton({ icon, label, tone, caption, onPress }: RoundProps) {
  return (
    <button type="button" className={cx(styles.roundWrap, caption && styles.withCaption)} aria-label={label} onClick={onPress}>
      <span className={cx(styles.round, styles[tone])}>
        <Icon name={icon} size={tone === 'voice' ? 38 : 30} />
      </span>
      {caption && <span className={styles.caption}>{caption}</span>}
    </button>
  );
}

interface PillProps {
  children: ReactNode;
  /** `go` moves the lesson forward; `quiet` is everything else. */
  tone: 'go' | 'quiet';
  size?: 'large' | 'step' | 'medium';
  icon?: IconName;
  onPress?: () => void;
}

export function PillButton({ children, tone, size = 'medium', icon, onPress }: PillProps) {
  return (
    <button type="button" className={cx(styles.pill, styles[tone], styles[size])} onClick={onPress}>
      {children}
      {icon && <Icon name={icon} size={size === 'large' ? 36 : 30} strokeWidth={2.6} />}
    </button>
  );
}
