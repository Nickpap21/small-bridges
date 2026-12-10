import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import styles from './Shrink.module.css';
import { cx } from './cx';

interface Props {
  /** Where the content sits when it is narrower than its room. */
  align?: 'start' | 'center';
  className?: string;
  children: ReactNode;
}

/**
 * Lays its content out at the size it was designed at and, when that is
 * wider than the room there is, shows it smaller as one piece. The boards
 * were drawn for a four-letter word; a lesson with a longer one keeps the
 * same layout with smaller cards instead of running off the board.
 *
 * The size is set before the first paint and does not animate.
 */
export function Shrink({ align = 'start', className, children }: Props) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ scale: 1, height: 0 });

  useLayoutEffect(() => {
    const room = outer.current;
    const content = inner.current;
    if (!room || !content) return;
    const measure = () => {
      const width = content.offsetWidth;
      if (room.clientWidth === 0 || width === 0) return;
      const scale = Math.min(1, Math.floor((room.clientWidth / width) * 1000) / 1000);
      const height = scale < 1 ? Math.round(content.offsetHeight * scale * 10) / 10 : 0;
      setFit((now) => (now.scale === scale && now.height === height ? now : { scale, height }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(room);
    observer.observe(content);
    return () => observer.disconnect();
  }, []);

  const small = fit.scale < 1;
  return (
    <div ref={outer} className={cx(styles.room, className)} style={small ? { height: fit.height } : undefined} data-shrunk={small ? '' : undefined}>
      <div ref={inner} className={cx(styles.content, align === 'center' && styles.center)} style={small ? { transform: `scale(${fit.scale})` } : undefined}>
        {children}
      </div>
    </div>
  );
}
