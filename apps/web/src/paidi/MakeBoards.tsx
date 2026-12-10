import {
  MAKE_ACTIVITIES,
  PALETTE,
  PUZZLE_GRID,
  SCENE_CANVAS,
  colouringPots,
  nameWithArticle,
  puzzleSolved,
  songLines,
  trayPieces,
  type Box,
  type MakeActivity,
  type MakeState,
  type PaletteColour,
  type Stage,
} from '@small-bridges/domain';
import { useEffect, useEffectEvent, useState, type CSSProperties, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { chantEnded, chantStart, chantStep, litBeat, type ChantEvent } from '../lesson-play/chant';
import { ColouringSvg } from '../scene/ColouringSvg';
import { SceneSvg } from '../scene/SceneSvg';
import { Icon, type IconName } from '../ui/Icon';
import { PictureFrame } from '../ui/PictureFrame';
import { Shrink } from '../ui/Shrink';
import { Tile } from '../ui/Tile';
import { PillButton, RoundButton } from '../ui/buttons';
import { cx } from '../ui/cx';
import { Anchors, Board, GoButton, Main, Side, type Frame } from './Board';
import { Draggable } from './Draggable';
import styles from './board.module.css';

type Next = Stage | 'end' | null;

const ACTIVITY_ICON: Record<MakeActivity, IconName> = { colouring: 'brush', puzzle: 'piece', song: 'note' };

/** Board P05a: three things to make. Whichever the child picks is right. */
export function ChooseBoard({ frame, next, onPick, onNext }: { frame: Frame; next: Next; onPick: (activity: MakeActivity) => void; onNext: () => void }) {
  const { t } = useTranslation();
  return (
    <Board name="choose" frame={frame}>
      <Side frame={frame} />
      <Main title={t('lesson.make.title')}>
        <div className={styles.choices}>
          {MAKE_ACTIVITIES.map((activity) => (
            <button key={activity} type="button" className={styles.choice} onClick={() => onPick(activity)}>
              <span className={cx(styles.choiceMark, styles[`choice-${activity}`])}>
                <Icon name={ACTIVITY_ICON[activity]} size={56} />
              </span>
              {t(`lesson.make.${activity}`)}
            </button>
          ))}
        </div>
        {next && <GoButton to={next === 'end' ? undefined : next} onPress={onNext} />}
      </Main>
    </Board>
  );
}

interface ActivityProps {
  frame: Frame;
  /** The stage after this one, once the child has made something. */
  next: Next;
  /** «Κάτι άλλο»: back to the three choices. What was made stays as it is. */
  onOther: () => void;
  onNext: () => void;
}

/**
 * Colouring and the puzzle: the picture is the board. Under it, where Βλέπω
 * has the sentence, are the way back to the choices and, once something has
 * been made, the way on.
 */
function PictureActivity({ name, frame, next, title, picture, children, onOther, onNext }: ActivityProps & { name: string; title: string; picture: ReactNode; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <Board name={name} frame={frame}>
      <div className={styles.pictureColumn}>
        <PictureFrame size="large">{picture}</PictureFrame>
        <div className={styles.strip}>
          <PillButton tone="quiet" size="small" icon="back" onPress={onOther}>
            {t('lesson.make.other')}
          </PillButton>
          {next && <GoButton onPress={onNext} />}
        </div>
      </div>
      <div className={styles.wordColumn}>
        <h1 className={styles.heading}>{title}</h1>
        {children}
        <div className={styles.anchors}>
          <Anchors frame={frame} />
        </div>
      </div>
    </Board>
  );
}

interface ColourProps extends ActivityProps {
  colouring: MakeState['colouring'];
  onPot: (colour: PaletteColour) => void;
  onPaint: (region: string) => void;
  onWipe: () => void;
  onSayWord: () => void;
}

/** Board P05b: the picture as ink lines, six pots of paint, and a way to start again. No colour is wrong. */
export function ColourBoard({ colouring, onPot, onPaint, onWipe, onSayWord, ...activity }: ColourProps) {
  const { t } = useTranslation();
  const { draft, object, lesson } = activity.frame.pkg;
  const potName = (colour: PaletteColour) => t(`lesson.colouring.pot.${colour}`);
  return (
    <PictureActivity
      {...activity}
      name="colouring"
      title={t('lesson.colouring.title')}
      picture={
        <ColouringSvg
          scene={draft.scene}
          object={object}
          fills={colouring.fills}
          label={t('lesson.colouring.page')}
          objectLabel={nameWithArticle(lesson)}
          regionLabel={(word, colour, background) => {
            const thing = background ? t('lesson.colouring.background') : (word ?? t('lesson.colouring.thing'));
            return colour ? t('lesson.colouring.coloured', { thing, colour: potName(colour as PaletteColour) }) : t('lesson.colouring.blank', { thing });
          }}
          onPaint={onPaint}
          onTouchObject={onSayWord}
        />
      }
    >
      <div className={styles.pots} role="group" aria-label={t('lesson.colouring.pots')}>
        {colouringPots.map((colour) => (
          <button
            key={colour}
            type="button"
            className={cx(styles.pot, colouring.pot === colour && styles.potInHand)}
            style={{ background: PALETTE[colour] }}
            aria-label={potName(colour)}
            aria-pressed={colouring.pot === colour}
            data-pot={colour}
            onClick={() => onPot(colour)}
          />
        ))}
      </div>
      <PillButton tone="quiet" size="tiny" icon="eraser" onPress={onWipe}>
        {t('lesson.colouring.erase')}
      </PillButton>
    </PictureActivity>
  );
}

const PIECES = Array.from({ length: PUZZLE_GRID.columns * PUZZLE_GRID.rows }, (_, piece) => piece);
const PIECE = { width: SCENE_CANVAS.width / PUZZLE_GRID.columns, height: SCENE_CANVAS.height / PUZZLE_GRID.rows };
const PIECE_TILTS = [3, -2, 2, -3, 1, -1];

/** The part of the picture that is on a piece. */
function partOf(piece: number): Box {
  const left = (piece % PUZZLE_GRID.columns) * PIECE.width;
  const top = Math.floor(piece / PUZZLE_GRID.columns) * PIECE.height;
  return { left, top, right: left + PIECE.width, bottom: top + PIECE.height };
}

interface PuzzleProps extends ActivityProps {
  puzzle: MakeState['puzzle'];
  onFit: (piece: number, slot?: number) => void;
}

/**
 * Board P05c: the picture cut into six pieces. The faint picture shows where
 * each goes. A piece is tapped (it goes to its own place) or carried; one
 * carried to another place lies back in the tray.
 */
export function PuzzleBoard({ puzzle, onFit, ...activity }: PuzzleProps) {
  const { t } = useTranslation();
  const { draft, object } = activity.frame.pkg;
  const solved = puzzleSolved(puzzle);
  const inTray = trayPieces(puzzle);
  return (
    <PictureActivity
      {...activity}
      name="puzzle"
      title={t('lesson.puzzle.title')}
      picture={
        solved ? (
          <SceneSvg scene={draft.scene} object={object} label={t('lesson.puzzle.whole', { description: draft.description })} />
        ) : (
          <div className={styles.puzzle}>
            <SceneSvg scene={draft.scene} object={object} className={styles.guide} />
            <div className={styles.cells} role="group" aria-label={t('lesson.puzzle.guide')}>
              {PIECES.map((piece) =>
                puzzle.placed.includes(piece) ? (
                  <div key={piece} className={styles.cell} data-slot={piece} data-piece={piece}>
                    <SceneSvg scene={draft.scene} object={object} part={partOf(piece)} />
                  </div>
                ) : (
                  <div key={piece} className={cx(styles.cell, styles.cellEmpty)} data-slot={piece} role="img" aria-label={t('child.emptySlot')} />
                ),
              )}
            </div>
          </div>
        )
      }
    >
      {inTray.length > 0 && (
        <div className={styles.pieceTray} role="group" aria-label={t('lesson.puzzle.pieces')}>
          {inTray.map((piece) => (
            <Draggable key={piece} label={t(`lesson.puzzle.piece.${piece}`)} onTap={() => onFit(piece)} onDrop={(slot) => onFit(piece, slot)}>
              <span
                className={cx(styles.piece, puzzle.sunk.includes(piece) && styles.pieceSunk)}
                style={{ '--tilt': `${PIECE_TILTS[piece % PIECE_TILTS.length] ?? 0}deg` } as CSSProperties}
                data-piece={piece}
                data-state={puzzle.sunk.includes(piece) ? 'sunk' : 'idle'}
              >
                <SceneSvg scene={draft.scene} object={object} part={partOf(piece)} />
              </span>
            </Draggable>
          ))}
        </div>
      )}
    </PictureActivity>
  );
}

/** The breath between two beats of the chant, in milliseconds. It keeps the chant steady and unhurried. */
const BREATH = 180;

interface SongProps extends ActivityProps {
  /** The chant was heard through to its end. */
  onSung: () => void;
}

/**
 * Board P05d: the word as a chant, said by the app's voice at a steady pace.
 * It has no tune and no instruments. It plays only when the child presses
 * play, lights the card being said, and stops at the end.
 */
export function SongBoard({ frame, next, onOther, onNext, onSung }: SongProps) {
  const { t } = useTranslation();
  const { lesson } = frame.pkg;
  const { speaker } = frame;
  const lines = songLines(lesson);
  const beats = lines.flat();
  const [chant, setChant] = useState(chantStart);

  const step = (event: ChantEvent) => {
    if (chantEnded(chant, event, beats.length)) onSung();
    setChant(chantStep(chant, event, beats.length));
  };
  const said = useEffectEvent(() => step('said'));

  // While it plays, each beat is said once; the next follows when this one has been said to its end.
  const { at, playing } = chant;
  useEffect(() => {
    if (!playing) return;
    const beat = beats[at];
    if (!beat) return;
    let breath: ReturnType<typeof setTimeout> | undefined;
    speaker.say([beat], () => {
      breath = setTimeout(said, BREATH);
    });
    // Whoever stops the chant (pause, «Άκου ξανά», walking on) also stops or replaces the voice; here only the breath is dropped.
    return () => clearTimeout(breath);
    // `beats` is worked out from the lesson, which does not change while the board is up.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at, playing, speaker]);

  const lit = litBeat(chant);
  /** The chant gives way to anything else that speaks or leaves. */
  const pauseThen = (act: () => void) => () => {
    step('pause');
    act();
  };
  const pause = pauseThen(() => speaker.stop());
  const quietFrame: Frame = { ...frame, onRepeat: pauseThen(frame.onRepeat) };
  let index = 0;
  return (
    <Board name="song" frame={quietFrame}>
      <Side frame={quietFrame} />
      <Main title={lesson.genitive ? t('lesson.song.title', { of: lesson.genitive }) : t('lesson.song.titleBare')}>
        <Shrink>
          <div className={styles.song} role="group" aria-label={t('lesson.song.words')}>
            {lines.map((line, row) => (
              <div key={row} className={styles.songLine}>
                {line.map((beat) => {
                  const beatIndex = index++;
                  return <Tile key={beatIndex} kind={beat.kind === 'word' ? 'beatWord' : 'beat'} text={beat.text} state={lit === beatIndex ? 'lit' : 'idle'} />;
                })}
              </div>
            ))}
          </div>
        </Shrink>
        <div className={styles.songControls}>
          {playing ? (
            <RoundButton tone="play" icon="pause" label={t('lesson.song.pause')} onPress={pause} />
          ) : (
            <RoundButton tone="play" icon="start" label={t('lesson.song.play')} onPress={() => step('play')} />
          )}
          <PillButton tone="quiet" size="small" icon="again" onPress={() => step('restart')}>
            {t('lesson.song.restart')}
          </PillButton>
          <PillButton tone="quiet" size="small" icon="back" onPress={pauseThen(onOther)}>
            {t('lesson.make.other')}
          </PillButton>
        </div>
        {next && <GoButton to={next === 'end' ? undefined : next} onPress={onNext} />}
      </Main>
    </Board>
  );
}
