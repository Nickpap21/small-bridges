import { useRef, useState, type PointerEvent, type ReactNode } from 'react';
import styles from './Draggable.module.css';
import { cx } from '../ui/cx';

interface Props {
  /** The card was touched and let go where it lay. */
  onTap: () => void;
  /** The card was carried to a place and let go there. */
  onDrop: (slot: number) => void;
  /** What a screen reader calls the card when what is on it is a picture, not text. */
  label?: string;
  children: ReactNode;
}

/** A finger rests and wobbles; only a real pull counts as carrying the card. */
const PULL = 6;
/** How far outside a place a card may be let go and still count as on it, in CSS pixels of the design. */
const REACH = 20;

function slotUnder(x: number, y: number, scale: number): number | null {
  const slots = [...document.querySelectorAll<HTMLElement>('[data-slot]')].map((slot) => ({ index: Number(slot.dataset.slot), box: slot.getBoundingClientRect() }));
  const within = (reach: number) =>
    slots.find(({ box }) => x >= box.left - reach && x <= box.right + reach && y >= box.top - reach && y <= box.bottom + reach)?.index ?? null;
  // The place the finger is on wins; only then a place it is merely close to (places can lie side by side).
  return within(0) ?? within(REACH * scale);
}

/**
 * A card the child can either tap or carry. Both do the same thing in the
 * end, so a child who cannot drag is never stuck. The card follows the
 * finger exactly and moves for no other reason.
 */
export function Draggable({ onTap, onDrop, label, children }: Props) {
  const pull = useRef<{ pointer: number; x: number; y: number; scale: number; carried: boolean } | null>(null);
  const carriedLast = useRef(false);
  const [offset, setOffset] = useState<{ x: number; y: number } | null>(null);

  const down = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 || pull.current) return;
    const element = event.currentTarget;
    element.setPointerCapture(event.pointerId);
    // The whole board is scaled to fit the tablet; the finger moves in screen pixels.
    const scale = element.getBoundingClientRect().width / element.offsetWidth || 1;
    pull.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, scale, carried: false };
    carriedLast.current = false;
  };

  const move = (event: PointerEvent<HTMLButtonElement>) => {
    const now = pull.current;
    if (!now || now.pointer !== event.pointerId) return;
    const dx = event.clientX - now.x;
    const dy = event.clientY - now.y;
    if (!now.carried && Math.hypot(dx, dy) < PULL) return;
    now.carried = true;
    setOffset({ x: dx / now.scale, y: dy / now.scale });
  };

  const up = (event: PointerEvent<HTMLButtonElement>) => {
    const now = pull.current;
    if (!now || now.pointer !== event.pointerId) return;
    pull.current = null;
    setOffset(null);
    if (!now.carried) return;
    carriedLast.current = true;
    const slot = slotUnder(event.clientX, event.clientY, now.scale);
    if (slot !== null) onDrop(slot);
  };

  const cancel = () => {
    pull.current = null;
    setOffset(null);
  };

  const click = () => {
    // Letting go after carrying also arrives as a click; it has been handled already.
    if (carriedLast.current) {
      carriedLast.current = false;
      return;
    }
    onTap();
  };

  return (
    <button
      type="button"
      className={cx(styles.draggable, offset && styles.carried)}
      aria-label={label}
      style={offset ? { transform: `translate(${offset.x}px, ${offset.y}px)` } : undefined}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={cancel}
      onClick={click}
    >
      {children}
    </button>
  );
}
