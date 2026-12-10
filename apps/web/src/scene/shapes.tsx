import { PALETTE, type Shape } from '@small-bridges/domain';
import type { ReactElement } from 'react';

/**
 * How a picture is drawn. `picture` is cut paper in colour; `outline` is the
 * same shapes as ink lines on white, for the colouring page and the worksheet.
 */
export type DrawMode = 'picture' | 'outline';

const OUTLINE = { fill: '#FFFFFF', stroke: PALETTE.ink, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;

/** Shapes smaller than this stay solid ink in an outline drawing (an eye, a button). */
const DOT = 6;

function isDot(shape: Shape): boolean {
  return shape.t === 'circle' && shape.r < DOT;
}

/** Builds one SVG element from one validated shape. Nothing is ever inserted as markup. */
export function drawShape(shape: Shape, mode: DrawMode, key: number, outlineWidth: number): ReactElement {
  const paint =
    mode === 'picture' || isDot(shape)
      ? { fill: shape.fill ? PALETTE[shape.fill] : 'none' }
      : { ...OUTLINE, strokeWidth: outlineWidth };

  switch (shape.t) {
    case 'rect':
      return <rect key={key} x={shape.x} y={shape.y} width={shape.w} height={shape.h} rx={shape.rx} {...paint} />;
    case 'circle':
      return <circle key={key} cx={shape.cx} cy={shape.cy} r={shape.r} {...paint} />;
    case 'ellipse':
      return <ellipse key={key} cx={shape.cx} cy={shape.cy} rx={shape.rx} ry={shape.ry} {...paint} />;
    case 'path': {
      if (shape.stroke && !shape.fill) {
        // A drawn line (rain, a ripple): in outline mode it is simply an ink line.
        return (
          <path
            key={key}
            d={shape.d}
            fill="none"
            stroke={mode === 'picture' ? PALETTE[shape.stroke] : PALETTE.ink}
            strokeWidth={mode === 'picture' ? shape.sw : outlineWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        );
      }
      const stroke =
        mode === 'picture' && shape.stroke
          ? { stroke: PALETTE[shape.stroke], strokeWidth: shape.sw, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
          : {};
      return <path key={key} d={shape.d} {...paint} {...stroke} />;
    }
  }
}
