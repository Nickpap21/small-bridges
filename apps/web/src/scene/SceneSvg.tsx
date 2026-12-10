import { PALETTE, SCENE_CANVAS, type Box, type LessonObject, type Placement, type Scene } from '@small-bridges/domain';
import { useId } from 'react';
import { cx } from '../ui/cx';
import styles from './scene.module.css';
import { drawShape, type DrawMode } from './shapes';

interface Props {
  scene: Scene;
  object: LessonObject;
  mode?: DrawMode;
  /** The colour of the lines of an outline drawing, when not the ink of the screen. */
  ink?: string;
  /** What a screen reader says about the picture. Without it the picture is decoration (a puzzle piece, a faint guide). */
  label?: string;
  /** Where the lesson object stands, when not where the scene puts it (hide-and-seek). */
  placement?: Placement;
  /** Draw the lesson object just beneath this scene object instead of in front of everything. */
  behind?: number | null;
  /** The word of the thing that is lifted. */
  lifted?: string | null;
  /** Show only this part of the picture, stretched to fill (a puzzle piece). */
  part?: Box;
  className?: string;
}

/** How far a lifted thing moves, in picture units; the ring around it moves with it (see scene.module.css). */
export const LIFT = { dx: -48, dy: 20 } as const;

/**
 * Draws a validated scene. The lesson object is not part of the scene: it
 * comes from the catalogue and is placed where the scene says, so it is the
 * same drawing in every picture.
 */
export function SceneSvg({ scene, object, mode = 'picture', ink, label, placement = scene.lessonObject, behind = null, lifted = null, part, className }: Props) {
  const id = useId();
  const shadow = mode === 'picture' ? `url(#${id})` : undefined;
  const scale = placement.w / object.viewBox.width;
  const dx = placement.x - object.viewBox.x * scale;
  const dy = placement.y - object.viewBox.y * scale;
  const lessonObject = (
    <g key="lesson-object" filter={shadow}>
      <g transform={`translate(${dx} ${dy}) scale(${scale})`} data-lesson-object={object.id}>
        {object.shapes.map((shape, i) => drawShape(shape, mode, i, 4.5 / scale, { ink }))}
      </g>
    </g>
  );
  const view = part ? `${part.left} ${part.top} ${part.right - part.left} ${part.bottom - part.top}` : `0 0 ${SCENE_CANVAS.width} ${SCENE_CANVAS.height}`;
  return (
    <svg
      className={className}
      viewBox={view}
      preserveAspectRatio={part ? 'none' : undefined}
      style={{ display: 'block', width: '100%', height: part ? '100%' : 'auto' }}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      {mode === 'picture' && (
        <defs>
          <filter id={id} x="-20%" y="-20%" width="140%" height="160%">
            <feDropShadow dx="0" dy="6" stdDeviation="5" floodColor="#3C2D19" floodOpacity="0.32" />
          </filter>
          {/* A lifted thing is further from the paper, so its shadow is longer and softer. */}
          <filter id={`${id}-high`} x="-30%" y="-30%" width="160%" height="190%">
            <feDropShadow dx="0" dy="14" stdDeviation="9" floodColor="#3C2D19" floodOpacity="0.3" />
          </filter>
        </defs>
      )}
      <rect width={SCENE_CANVAS.width} height={SCENE_CANVAS.height} fill={mode === 'picture' ? PALETTE[scene.background] : '#FFFFFF'} />
      {scene.objects.flatMap((sceneObject, index) => {
        const up = sceneObject.word !== null && sceneObject.word === lifted;
        const group = (
          <g
            key={index}
            className={cx(styles.thing, up && styles.lifted)}
            filter={mode === 'picture' ? (up ? `url(#${id}-high)` : shadow) : undefined}
            data-word={sceneObject.word ?? undefined}
          >
            {sceneObject.shapes.map((shape, i) => drawShape(shape, mode, i, 4.5, { ink }))}
          </g>
        );
        return index === behind ? [lessonObject, group] : [group];
      })}
      {(behind === null || behind >= scene.objects.length) && lessonObject}
    </svg>
  );
}
