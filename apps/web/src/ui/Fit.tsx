import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import styles from './Fit.module.css';

interface Props {
  /** The size the content was designed at, in CSS pixels. */
  width: number;
  height: number;
  /** `screen` fills the window and centres; `width` only follows the width of its container. */
  into: 'screen' | 'width';
  children: ReactNode;
}

/**
 * Shows content at its designed size, scaled as one piece to fit. The child's
 * screens are laid out once for a 1180×820 tablet; on a smaller or larger
 * tablet everything keeps its place and proportions instead of reflowing, so
 * a button is never somewhere new.
 */
export function Fit({ width, height, into, children }: Props) {
  const outer = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useLayoutEffect(() => {
    const element = outer.current;
    if (!element) return;
    const measure = () => {
      const box = element.getBoundingClientRect();
      const byWidth = box.width / width;
      const next = into === 'screen' ? Math.min(byWidth, box.height / height) : Math.min(1, byWidth);
      if (next > 0) setScale(Math.round(next * 1000) / 1000);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [width, height, into]);

  return (
    <div ref={outer} className={into === 'screen' ? styles.screen : styles.width} style={into === 'width' ? { height: height * scale } : undefined}>
      <div className={styles.canvas} style={{ width, height, transform: `scale(${scale})` }}>
        {children}
      </div>
    </div>
  );
}
