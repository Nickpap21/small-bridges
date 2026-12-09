import type { LessonObject } from '@small-bridges/domain';
import { useId } from 'react';
import { drawShape, type DrawMode } from './shapes';

interface Props {
  object: LessonObject;
  /** Width in CSS pixels; the height follows the object's proportions. */
  width: number;
  mode?: DrawMode;
  /** How high the paper sits above the desk. */
  lift?: 'none' | 'low' | 'high';
  /** What a screen reader says. Without it the drawing is decorative. */
  label?: string;
  className?: string;
}

const LIFT = {
  low: { dy: 3, blur: 2.5, opacity: 0.32 },
  high: { dy: 6, blur: 5, opacity: 0.28 },
} as const;

/** The lesson object on its own: next to a word, on the bridge, in the notebook. */
export function LessonObjectSvg({ object, width, mode = 'picture', lift = 'low', label, className }: Props) {
  const id = useId();
  const { x, y, width: w, height: h } = object.viewBox;
  const shadow = mode === 'picture' && lift !== 'none' ? LIFT[lift] : null;
  return (
    <svg
      className={className}
      width={width}
      height={Math.round(width * object.aspect)}
      viewBox={`${x} ${y} ${w} ${h}`}
      style={{ flexShrink: 0, overflow: 'visible' }}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      {shadow && (
        <defs>
          <filter id={id} x="-20%" y="-20%" width="140%" height="170%">
            <feDropShadow dx="0" dy={shadow.dy} stdDeviation={shadow.blur} floodColor="#3C2D19" floodOpacity={shadow.opacity} />
          </filter>
        </defs>
      )}
      <g filter={shadow ? `url(#${id})` : undefined} data-lesson-object={object.id}>
        {object.shapes.map((shape, i) => drawShape(shape, mode, i, 2.2))}
      </g>
    </svg>
  );
}
