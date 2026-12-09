import { PALETTE, SCENE_CANVAS, type LessonObject, type Scene } from '@small-bridges/domain';
import { useId } from 'react';
import { drawShape, type DrawMode } from './shapes';

interface Props {
  scene: Scene;
  object: LessonObject;
  mode?: DrawMode;
  /** What a screen reader says about the picture. */
  label: string;
  className?: string;
}

/**
 * Draws a validated scene. The lesson object is not part of the scene: it
 * comes from the catalogue and is placed where the scene says, so it is the
 * same drawing in every picture.
 */
export function SceneSvg({ scene, object, mode = 'picture', label, className }: Props) {
  const id = useId();
  const filter = mode === 'picture' ? `url(#${id})` : undefined;
  const scale = scene.lessonObject.w / object.viewBox.width;
  const dx = scene.lessonObject.x - object.viewBox.x * scale;
  const dy = scene.lessonObject.y - object.viewBox.y * scale;
  return (
    <svg
      className={className}
      viewBox={`0 0 ${SCENE_CANVAS.width} ${SCENE_CANVAS.height}`}
      role="img"
      aria-label={label}
      style={{ display: 'block', width: '100%', height: 'auto' }}
    >
      {mode === 'picture' && (
        <defs>
          <filter id={id} x="-20%" y="-20%" width="140%" height="160%">
            <feDropShadow dx="0" dy="6" stdDeviation="5" floodColor="#3C2D19" floodOpacity="0.32" />
          </filter>
        </defs>
      )}
      <rect width={SCENE_CANVAS.width} height={SCENE_CANVAS.height} fill={mode === 'picture' ? PALETTE[scene.background] : '#FFFFFF'} />
      {scene.objects.map((sceneObject, index) => (
        <g key={index} filter={filter} data-word={sceneObject.word ?? undefined}>
          {sceneObject.shapes.map((shape, i) => drawShape(shape, mode, i, 4.5))}
        </g>
      ))}
      <g filter={filter}>
        <g transform={`translate(${dx} ${dy}) scale(${scale})`} data-lesson-object={object.id}>
          {object.shapes.map((shape, i) => drawShape(shape, mode, i, 4.5 / scale))}
        </g>
      </g>
    </svg>
  );
}
