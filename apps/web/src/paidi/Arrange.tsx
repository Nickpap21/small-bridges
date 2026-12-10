import { trayTiles, type Arrangement, type LessonObject } from '@small-bridges/domain';
import { useTranslation } from 'react-i18next';
import { LessonObjectSvg } from '../scene/LessonObjectSvg';
import { Shrink } from '../ui/Shrink';
import { Tile, type TileKind } from '../ui/Tile';
import { Slot, Tray } from '../ui/Tray';
import { Draggable } from './Draggable';
import styles from './board.module.css';

/** How the three card exercises differ on the boards: only in sizes. */
const LOOKS = {
  /** Board P03c: two syllables into a word. */
  syllables: { duck: 150, slot: 'syllable', placed: 'looseSyllable', loose: 'looseSyllable', width: 172, height: 132, gap: 30, tilts: [2, -3, 1] },
  /** Board P03d: the letters of the word in order. */
  letters: { duck: 110, slot: 'letter', placed: 'placedLetter', loose: 'looseLetter', width: 100, height: 116, gap: 22, tilts: [3, -2, 2, -3, 1] },
  /** Board P04b: writing the word with letter cards. */
  writing: { duck: 110, slot: 'letter', placed: 'placedLetter', loose: 'smallLetter', width: 92, height: 108, gap: 14, tilts: [2, -3, 1, -2, 3, -1] },
} as const satisfies Record<string, { slot: 'syllable' | 'letter'; placed: TileKind; loose: TileKind; [key: string]: unknown }>;

/** The width of the board's right column and the tray's own padding, from the design. */
const COLUMN = 602;
const TRAY_PADDING = { sides: 60, topAndBottom: 52 };

interface Props {
  arrangement: Arrangement;
  look: keyof typeof LOOKS;
  object: LessonObject;
  onPlace: (tile: string, slot?: number) => void;
}

/**
 * Places above, cards in a tray below. A card is tapped (it goes to the
 * first place that wants it) or carried to a place. A card that does not
 * belong where it was put lies back in the tray, flat and pale.
 */
export function Arrange({ arrangement, look, object, onPlace }: Props) {
  const { t } = useTranslation();
  const sizes = LOOKS[look];
  const inTray = trayTiles(arrangement);
  const tileById = new Map(arrangement.tiles.map((tile, index) => [tile.id, { ...tile, tilt: sizes.tilts[index % sizes.tilts.length] ?? 0 }]));

  // All the cards must fit the column when the exercise starts. The size is
  // worked out once from the full set, so cards never change size as the tray empties.
  const count = arrangement.tiles.length;
  const full = count * sizes.width + (count - 1) * sizes.gap + TRAY_PADDING.sides;
  const scale = Math.min(1, COLUMN / full);

  return (
    <>
      <Shrink>
        <div className={styles.prompt}>
          <LessonObjectSvg object={object} width={sizes.duck} lift="high" />
          <div className={styles.places} role="group" aria-label={t('lesson.places')}>
            {arrangement.slots.map((tileId, index) => {
              const tile = tileId === null ? undefined : tileById.get(tileId);
              return (
                <Slot key={index} index={index} size={sizes.slot} label={t('child.emptySlot')}>
                  {tile && <Tile kind={sizes.placed} text={tile.text} />}
                </Slot>
              );
            })}
          </div>
        </div>
      </Shrink>
      {inTray.length > 0 && (
        <div className={styles.trayFit} style={{ height: (sizes.height + TRAY_PADDING.topAndBottom) * scale }} role="group" aria-label={t('lesson.tray')}>
          <div className={styles.trayScaled} style={{ transform: `scale(${scale})` }}>
            <Tray gap={sizes.gap}>
              {inTray.map((tile) => (
                <Draggable key={tile.id} onTap={() => onPlace(tile.id)} onDrop={(slot) => onPlace(tile.id, slot)}>
                  <Tile
                    kind={sizes.loose}
                    text={tile.text}
                    tilt={tileById.get(tile.id)?.tilt ?? 0}
                    state={arrangement.sunk.includes(tile.id) ? 'sunk' : 'idle'}
                  />
                </Draggable>
              ))}
            </Tray>
          </div>
        </div>
      )}
    </>
  );
}
