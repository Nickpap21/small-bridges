import type { CSSProperties } from 'react';
import { Icon } from './Icon';
import { SchoolWord } from './SchoolWord';
import { Shrink } from './Shrink';
import styles from './Tile.module.css';
import { cx } from './cx';

/** The sizes of card the design uses. "Loose" cards lie on the desk at a slight angle. */
export type TileKind =
  | 'letter'
  | 'syllable'
  | 'word'
  | 'looseSyllable'
  | 'looseWord'
  | 'looseLetter'
  | 'placedLetter'
  | 'smallLetter'
  | 'named'
  | 'title'
  | 'made'
  | 'beat'
  | 'beatWord';

/** `lit` is the piece that was just spoken; `sunk` is a wrong choice that has settled back into the tray. */
export type TileState = 'idle' | 'lit' | 'sunk';

const TYPE_SIZE: Record<TileKind, number> = {
  letter: 72,
  syllable: 92,
  word: 76,
  looseSyllable: 96,
  looseWord: 54,
  looseLetter: 72,
  placedLetter: 72,
  smallLetter: 66,
  named: 54,
  title: 110,
  made: 110,
  beat: 44,
  beatWord: 44,
};

/**
 * Cards that hold a whole word are as wide as the design at least, and wider
 * for a longer word. Every other card has one size; a text too long for it is
 * written smaller.
 */
const GROWS: readonly TileKind[] = ['word', 'looseWord', 'title', 'made', 'beatWord'];

/** The cards of the chant light up while they are sung; they are not cards that speak when touched. */
const SUNG: readonly TileKind[] = ['beat', 'beatWord'];

interface Props {
  text: string;
  kind: TileKind;
  state?: TileState;
  /** Degrees; only loose cards are turned. */
  tilt?: number;
  /** With a handler the card is a button; without one it is just a card. */
  onPress?: () => void;
}

export function Tile({ text, kind, state = 'idle', tilt = 0, onPress }: Props) {
  const className = cx(styles.tile, styles[kind], state !== 'idle' && styles[state], onPress && styles.pressable);
  const style = { '--tilt': `${tilt}deg` } as CSSProperties;
  const content = (
    <>
      {GROWS.includes(kind) ? (
        <SchoolWord text={text} size={TYPE_SIZE[kind]} />
      ) : (
        <Shrink align="center" className={styles.text}>
          <SchoolWord text={text} size={TYPE_SIZE[kind]} />
        </Shrink>
      )}
      {(state !== 'idle' || kind === 'named') && !SUNG.includes(kind) && (
        <span className={styles.spoken}>
          <Icon name="speaker" size={18} />
        </span>
      )}
    </>
  );
  if (onPress) {
    return (
      <button type="button" className={className} style={style} data-card={kind} data-state={state} onClick={onPress}>
        {content}
      </button>
    );
  }
  return (
    <div className={className} style={style} data-card={kind} data-state={state}>
      {content}
    </div>
  );
}
