import { LETTER_METRICS, layoutWord, tracedLetters, type Point } from '@small-bridges/domain';
import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import styles from './TraceCard.module.css';

/** The writing card of board P04a, in CSS pixels of the design. */
const CARD = { width: 602, height: 240, midline: 96, baseline: 177, inset: 24 };
/** Letter units to pixels: the small letters stand exactly between the two ruled lines. */
const SCALE = (CARD.baseline - CARD.midline) / LETTER_METRICS.xHeight;
/** How far from a letter's pen line a finger may be and still be on it. A fingertip is wide and a six-year-old's line wavers. */
const TOLERANCE = 24;
/** One guide point every this many pixels along each stroke. */
const GUIDE_STEP = 6;
/** While the finger is down, look again after this many new points. */
const LOOK_EVERY = 10;

interface Props {
  word: string;
  /** Which letters count as written already. */
  written: readonly boolean[];
  /** The child's line now covers these letters. */
  onTraced: (letters: boolean[]) => void;
}

/**
 * The word in pale letters between two ruled lines, to be written over with
 * a finger. A letter turns dark when the child's line has covered most of
 * it. Direction and order are not judged, and nothing happens to a line
 * that misses: it simply stays on the card until «Σβήσε», which puts a
 * clean card in its place.
 */
export function TraceCard({ word, written, onTraced }: Props) {
  const { t } = useTranslation();
  const svg = useRef<SVGSVGElement>(null);
  const guides = useRef<Point[][]>([]);
  const ink = useRef<Point[]>([]);
  const drawing = useRef<{ pointer: number; sinceLook: number } | null>(null);
  const [lines, setLines] = useState<Point[][]>([]);

  const layout = layoutWord(word);
  const left = layout ? (CARD.width - layout.width * SCALE) / 2 : 0;

  // The pen line of each letter, as points on the card, measured from the drawn strokes.
  useLayoutEffect(() => {
    const groups = svg.current?.querySelectorAll<SVGGElement>('g[data-letter]') ?? [];
    guides.current = [...groups].map((group) => {
      const x = Number(group.dataset.x);
      return [...group.querySelectorAll('path')].flatMap((path) => {
        const length = path.getTotalLength();
        const steps = Math.max(1, Math.round((length * SCALE) / GUIDE_STEP));
        return Array.from({ length: steps + 1 }, (_, i) => {
          const point = path.getPointAtLength((length * i) / steps);
          return { x: left + (x + point.x) * SCALE, y: CARD.baseline + point.y * SCALE };
        });
      });
    });
  }, [word, left]);

  const look = () => onTraced(tracedLetters(guides.current, ink.current, TOLERANCE));

  const pointOf = (event: PointerEvent<SVGSVGElement>): Point => {
    const box = event.currentTarget.getBoundingClientRect();
    return { x: ((event.clientX - box.left) / box.width) * CARD.width, y: ((event.clientY - box.top) / box.height) * CARD.height };
  };

  const down = (event: PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0 || drawing.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drawing.current = { pointer: event.pointerId, sinceLook: 0 };
    const point = pointOf(event);
    ink.current.push(point);
    setLines((before) => [...before, [point]]);
  };

  const move = (event: PointerEvent<SVGSVGElement>) => {
    const now = drawing.current;
    if (!now || now.pointer !== event.pointerId) return;
    const point = pointOf(event);
    ink.current.push(point);
    setLines((before) => [...before.slice(0, -1), [...(before.at(-1) ?? []), point]]);
    now.sinceLook += 1;
    if (now.sinceLook >= LOOK_EVERY) {
      now.sinceLook = 0;
      look();
    }
  };

  const up = (event: PointerEvent<SVGSVGElement>) => {
    if (drawing.current?.pointer !== event.pointerId) return;
    drawing.current = null;
    look();
  };

  if (!layout) return null;

  const done = [...word].filter((_, index) => written[index]);
  const status = done.length === 0 ? t('lesson.write.traceNone') : done.length === written.length ? t('lesson.write.traceAll') : t('lesson.write.traceSome', { letters: done.join(', ') });

  return (
    <div className={styles.card}>
      <svg
        ref={svg}
        className={styles.surface}
        viewBox={`0 0 ${CARD.width} ${CARD.height}`}
        role="img"
        aria-label={`${t('lesson.write.traceLabel', { word })} ${status}`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      >
        <line className={styles.midline} x1={CARD.inset} x2={CARD.width - CARD.inset} y1={CARD.midline} y2={CARD.midline} />
        <line className={styles.baseline} x1={CARD.inset} x2={CARD.width - CARD.inset} y1={CARD.baseline} y2={CARD.baseline} />
        <g
          transform={`translate(${left} ${CARD.baseline}) scale(${SCALE})`}
          fill="none"
          strokeWidth={LETTER_METRICS.strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {layout.letters.map((letter, index) => (
            <g key={index} data-letter={index} data-x={letter.x} data-written={written[index] ? 'yes' : 'no'} className={written[index] ? styles.written : styles.pending} transform={`translate(${letter.x} 0)`}>
              {letter.strokes.map((d, i) => (
                <path key={i} d={d} />
              ))}
            </g>
          ))}
        </g>
        {lines.map((line, index) => (
          <polyline key={index} className={styles.ink} points={line.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ')} />
        ))}
      </svg>
    </div>
  );
}
