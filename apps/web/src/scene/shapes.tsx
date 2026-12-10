import { PALETTE, hasInside, type Shape } from '@small-bridges/domain';
import type { ReactElement, SVGAttributes } from 'react';

/**
 * How a picture is drawn. `picture` is cut paper in colour; `outline` is the
 * same shapes as ink lines on white, for the colouring page and the worksheet.
 */
export type DrawMode = 'picture' | 'outline';

const OUTLINE = { stroke: PALETTE.ink, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;
const WHITE = '#FFFFFF';

interface Options {
  /** In an outline drawing: the colour inside the shape instead of white. */
  inside?: string;
  /** Anything else the element should carry: a name, a handler. */
  attributes?: SVGAttributes<SVGElement> & Record<`data-${string}`, string>;
}

/** Builds one SVG element from one validated shape. Nothing is ever inserted as markup. */
export function drawShape(shape: Shape, mode: DrawMode, key: number, outlineWidth: number, { inside = WHITE, attributes = {} }: Options = {}): ReactElement {
  if (shape.t === 'path' && shape.stroke && !shape.fill) {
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

  const own = shape.fill ? PALETTE[shape.fill] : 'none';
  const paint =
    mode === 'picture'
      ? { fill: own }
      : hasInside(shape)
        ? { ...OUTLINE, fill: inside, strokeWidth: outlineWidth }
        : // Too small or thin to colour in (an eye, the stick of an umbrella): solid ink.
          { fill: PALETTE.ink };

  switch (shape.t) {
    case 'rect':
      return <rect key={key} x={shape.x} y={shape.y} width={shape.w} height={shape.h} rx={shape.rx} {...paint} {...attributes} />;
    case 'circle':
      return <circle key={key} cx={shape.cx} cy={shape.cy} r={shape.r} {...paint} {...attributes} />;
    case 'ellipse':
      return <ellipse key={key} cx={shape.cx} cy={shape.cy} rx={shape.rx} ry={shape.ry} {...paint} {...attributes} />;
    case 'path': {
      const stroke =
        mode === 'picture' && shape.stroke
          ? { stroke: PALETTE[shape.stroke], strokeWidth: shape.sw, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
          : {};
      return <path key={key} d={shape.d} {...paint} {...stroke} {...attributes} />;
    }
  }
}
