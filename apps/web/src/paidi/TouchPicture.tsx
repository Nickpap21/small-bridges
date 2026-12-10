import { SCENE_CANVAS, type LessonObject, type Scene } from '@small-bridges/domain';
import { useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import { SceneSvg } from '../scene/SceneSvg';
import { cx } from '../ui/cx';
import styles from './TouchPicture.module.css';

interface Props {
  scene: Scene;
  object: LessonObject;
  /** The word of the lesson object. */
  word: string;
  description: string;
  /** The thing touched most recently. */
  last: string | null;
  onTouch: (word: string) => void;
}

interface Spot {
  word: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Room between a thing and the ring around it, in picture units. */
const MARGIN = 16;

const percent = (part: number, whole: number) => `${(part / whole) * 100}%`;

/**
 * The picture with a ring around each thing that has a word.
 *
 * A finger means the thing it is on: the drawing under it decides, not the
 * ring, because rings overlap where things stand close together. A touch
 * inside a ring but beside the drawing means that ring's thing; where two
 * rings overlap, the one whose middle is nearer. Each ring is also a real
 * button, so the picture can be used with a keyboard or a screen reader.
 */
export function TouchPicture({ scene, object, word, description, last, onTouch }: Props) {
  const holder = useRef<HTMLDivElement>(null);
  const [named, setNamed] = useState<Spot[]>([]);

  // Where the scene's named things ended up is measured from the drawing itself.
  useLayoutEffect(() => {
    const groups = holder.current?.querySelectorAll<SVGGElement>('g[data-word]') ?? [];
    setNamed(
      [...groups].map((group) => {
        const box = group.getBBox();
        return { word: group.dataset.word ?? '', x: box.x, y: box.y, width: box.width, height: box.height };
      }),
    );
  }, [scene]);

  const { x, y, w } = scene.lessonObject;
  const spots = [...named, { word, x, y, width: w, height: w * object.aspect }];

  const touch = (event: MouseEvent<HTMLDivElement>) => {
    const picture = holder.current;
    if (!picture) return;
    const drawn = document.elementsFromPoint(event.clientX, event.clientY).find((element) => element instanceof SVGGeometryElement && picture.contains(element));
    const group = drawn?.closest<SVGGElement>('g[data-word], g[data-lesson-object]');
    if (group) {
      onTouch(group.dataset.word ?? word);
      return;
    }
    const box = picture.getBoundingClientRect();
    const px = ((event.clientX - box.left) / box.width) * SCENE_CANVAS.width;
    const py = ((event.clientY - box.top) / box.height) * SCENE_CANVAS.height;
    /** 0 at the middle of a ring, 1 on the ring itself. */
    const reach = (spot: Spot) => Math.hypot((px - spot.x - spot.width / 2) / (spot.width / 2 + MARGIN), (py - spot.y - spot.height / 2) / (spot.height / 2 + MARGIN));
    const nearest = spots.filter((spot) => reach(spot) <= 1).sort((one, other) => reach(one) - reach(other))[0];
    if (nearest) onTouch(nearest.word);
  };

  return (
    <div ref={holder} className={styles.picture} onClick={touch}>
      <SceneSvg scene={scene} object={object} label={description} />
      {spots.map((spot, index) => (
        <button
          key={index}
          type="button"
          className={cx(styles.spot, last === spot.word && styles.touched)}
          style={{
            left: percent(spot.x - MARGIN, SCENE_CANVAS.width),
            top: percent(spot.y - MARGIN, SCENE_CANVAS.height),
            width: percent(spot.width + MARGIN * 2, SCENE_CANVAS.width),
            height: percent(spot.height + MARGIN * 2, SCENE_CANVAS.height),
          }}
          aria-label={spot.word}
          aria-pressed={last === spot.word}
          onClick={(event) => {
            // Reached only without a pointer (the ring lets fingers through to the drawing).
            event.stopPropagation();
            onTouch(spot.word);
          }}
        />
      ))}
    </div>
  );
}
