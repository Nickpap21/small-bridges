import { BACKGROUND, PALETTE, SCENE_CANVAS, hasInside, type ColouringState, type LessonObject, type Scene } from '@small-bridges/domain';
import type { KeyboardEvent, MouseEvent } from 'react';
import styles from './scene.module.css';
import { drawShape } from './shapes';

interface Props {
  scene: Scene;
  object: LessonObject;
  fills: ColouringState['fills'];
  /** What a screen reader says about the page as a whole. */
  label: string;
  /** What a screen reader says about one region, e.g. «σύννεφο, μπλε». `word` is null for things without a name. */
  regionLabel: (word: string | null, colour: string | null, background: boolean) => string;
  /** The lesson object's own name, e.g. «Το παπί». */
  objectLabel: string;
  onPaint: (region: string) => void;
  onTouchObject: () => void;
}

const WHITE = '#FFFFFF';

/**
 * The lesson's picture as a colouring page: the same shapes as ink lines on
 * white. Every shape with an inside takes the colour of the pot in hand when
 * touched. The lesson object is there in its own colours, the same drawing
 * as everywhere else; touching it says its word.
 */
export function ColouringSvg({ scene, object, fills, label, regionLabel, objectLabel, onPaint, onTouchObject }: Props) {
  const scale = scene.lessonObject.w / object.viewBox.width;
  const dx = scene.lessonObject.x - object.viewBox.x * scale;
  const dy = scene.lessonObject.y - object.viewBox.y * scale;

  /** A region answers to a finger and to Enter or Space. */
  const button = (name: string, act: () => void) => ({
    role: 'button',
    tabIndex: 0,
    'aria-label': name,
    className: styles.region,
    onClick: act,
    // A finger colours; it does not leave a keyboard's focus ring around the shape it touched.
    onMouseDown: (event: MouseEvent<SVGElement>) => event.preventDefault(),
    onKeyDown: (event: KeyboardEvent<SVGElement>) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      act();
    },
  });
  const colour = (region: string) => fills[region] ?? null;

  return (
    <svg viewBox={`0 0 ${SCENE_CANVAS.width} ${SCENE_CANVAS.height}`} role="group" aria-label={label} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <rect
        width={SCENE_CANVAS.width}
        height={SCENE_CANVAS.height}
        fill={fills[BACKGROUND] ? PALETTE[fills[BACKGROUND]] : WHITE}
        data-region={BACKGROUND}
        {...button(regionLabel(null, colour(BACKGROUND), true), () => onPaint(BACKGROUND))}
      />
      {scene.objects.map((sceneObject, o) => (
        <g key={o}>
          {sceneObject.shapes.map((shape, s) => {
            const region = `${o}-${s}`;
            if (!hasInside(shape)) return drawShape(shape, 'outline', s, 4.5);
            const filled = fills[region];
            return drawShape(shape, 'outline', s, 4.5, {
              inside: filled ? PALETTE[filled] : WHITE,
              attributes: { 'data-region': region, ...button(regionLabel(sceneObject.word, colour(region), false), () => onPaint(region)) },
            });
          })}
        </g>
      ))}
      <g transform={`translate(${dx} ${dy}) scale(${scale})`} data-lesson-object={object.id} {...button(objectLabel, onTouchObject)}>
        {object.shapes.map((shape, i) => drawShape(shape, 'outline', i, 4.5 / scale, shape.fill ? { inside: PALETTE[shape.fill] } : {}))}
      </g>
    </svg>
  );
}
