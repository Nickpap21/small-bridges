import { LETTER_METRICS, layoutWord } from '@small-bridges/domain';
import styles from './SchoolWord.module.css';

interface Props {
  /** A letter, a syllable or a word of the lesson. */
  text: string;
  /** Type size in CSS pixels, as if this were set in a typeface. */
  size: number;
}

/** How much of the type size the small letters take up. */
const X_HEIGHT_RATIO = 0.53;

/** Room above the baseline (tall letters, accents) and below it (tails), in letter units. */
const ABOVE = 186;
const BELOW = 50;
const SIDE = LETTER_METRICS.strokeWidth / 2 + 2;

/**
 * Lesson text in the school's letter shapes. The letters are drawn stroke by
 * stroke from the same data the tracing stage and the worksheet use. When a
 * letter has no drawing yet, the whole text is set in the fallback typeface,
 * so one word never mixes two kinds of letters.
 */
export function SchoolWord({ text, size }: Props) {
  const layout = layoutWord(text);
  if (!layout) {
    return (
      <span className={styles.fallback} style={{ fontSize: size }} lang="el">
        {text}
      </span>
    );
  }
  const scale = (size * X_HEIGHT_RATIO) / LETTER_METRICS.xHeight;
  const width = layout.width + SIDE * 2;
  const height = ABOVE + BELOW;
  return (
    <span className={styles.word} lang="el">
      <svg
        width={Math.round(width * scale * 10) / 10}
        height={Math.round(height * scale * 10) / 10}
        viewBox={`${-SIDE} ${-ABOVE} ${width} ${height}`}
        fill="none"
        stroke="currentColor"
        strokeWidth={LETTER_METRICS.strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        data-school-letters=""
      >
        {layout.letters.map((letter, index) => (
          <g key={index} transform={`translate(${letter.x} 0)`}>
            {letter.strokes.map((d, i) => (
              <path key={i} d={d} />
            ))}
          </g>
        ))}
      </svg>
      <span className="visually-hidden">{text}</span>
    </span>
  );
}
