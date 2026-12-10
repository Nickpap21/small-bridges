import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';
import styles from './buttons.module.css';
import { cx } from './cx';

interface RoundProps {
  icon: IconName;
  /** What the button does, for screen readers and for the visible caption. */
  label: string;
  /**
   * `voice` is the big terracotta "say it again" button; `paper` is the smaller one next to a word.
   * `play` and `playLarge` are green and start or stop something that plays. `record` is the
   * microphone, and `recording` is the same button while it listens.
   */
  tone: 'voice' | 'paper' | 'play' | 'playLarge' | 'record' | 'recording';
  /** Show the label next to the button instead of only announcing it. */
  caption?: string;
  onPress?: () => void;
}

const ICON_SIZE: Record<RoundProps['tone'], number> = { voice: 38, paper: 30, play: 36, playLarge: 46, record: 30, recording: 30 };

export function RoundButton({ icon, label, tone, caption, onPress }: RoundProps) {
  return (
    <button type="button" className={cx(styles.roundWrap, caption && styles.withCaption)} aria-label={label} onClick={onPress}>
      <span className={cx(styles.round, styles[tone])}>
        <Icon name={icon} size={ICON_SIZE[tone]} />
      </span>
      {caption && <span className={cx(styles.caption, tone === 'playLarge' && styles.captionLarge)}>{caption}</span>}
    </button>
  );
}

interface PillProps {
  children: ReactNode;
  /** `go` moves the lesson forward; `quiet` is everything else. */
  tone: 'go' | 'quiet';
  size?: 'large' | 'step' | 'medium' | 'small' | 'tiny';
  icon?: IconName;
  /** As wide as the column it is in. */
  wide?: boolean;
  onPress?: () => void;
}

const PILL_ICON: Record<NonNullable<PillProps['size']>, number> = { large: 36, step: 30, medium: 30, small: 26, tiny: 23 };

export function PillButton({ children, tone, size = 'medium', icon, wide = false, onPress }: PillProps) {
  const light = size === 'small' || size === 'tiny';
  return (
    <button type="button" className={cx(styles.pill, styles[tone], styles[size], wide && styles.wide)} onClick={onPress}>
      {children}
      {icon && <Icon name={icon} size={PILL_ICON[size]} strokeWidth={light ? 2.2 : 2.6} />}
    </button>
  );
}
