import { readLines, readStepDone, readTurn, type ReadState, type Stage, type Utterance } from '@small-bridges/domain';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useTablet } from '../app/tablet';
import { deviceRecorder, type Recording } from '../lesson-play/recorder';
import { SceneSvg } from '../scene/SceneSvg';
import { Icon } from '../ui/Icon';
import { PictureFrame } from '../ui/PictureFrame';
import { TokenMark } from '../ui/TokenMark';
import { RoundButton } from '../ui/buttons';
import { cx } from '../ui/cx';
import { Badge, Board, GoButton, Repeat, type Frame } from './Board';
import styles from './board.module.css';

/**
 * The two boards of Διαβάζω share a layout: the school book on the left, and
 * on the right the lesson's picture (small, as a reminder), what to do, and
 * at the bottom «Άκου ξανά» with the way on beside it.
 */
function ReadBoard({ name, frame, title, go, children }: { name: string; frame: Frame; title: string; go: ReactNode; children: ReactNode }) {
  const { t } = useTranslation();
  const { pkg } = frame;
  const { pages } = pkg.lesson;
  const numbers = pages ? (pages.to > pages.from ? [pages.from, pages.to] : [pages.from]) : [null];
  return (
    <Board name={name} frame={frame}>
      <div className={styles.bookColumn}>
        {/* The app does not hold the book's pages. It shows where they are in the child's own copy. */}
        <div className={styles.book} role="group" aria-label={t('lesson.read.book')}>
          {numbers.map((page, index) => (
            <div key={index} className={styles.bookPage}>
              <div className={styles.bookPaper}>
                <Icon name="read" size={34} />
                <span className={styles.bookLine}>{t('lesson.read.openBook')}</span>
                <span className={styles.bookWhere} data-page-number>
                  {[pkg.book, page === null ? null : t('lesson.read.page', { page })].filter(Boolean).join(' · ')}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className={styles.readColumn}>
        <div className={styles.readTop}>
          <PictureFrame size="thumb">
            <SceneSvg scene={pkg.draft.scene} object={pkg.object} label={pkg.draft.description} />
          </PictureFrame>
          <Badge frame={frame} />
        </div>
        <h1 className={styles.heading}>{title}</h1>
        {children}
        <div className={styles.readBottom}>
          <Repeat frame={frame} />
          {go}
        </div>
      </div>
    </Board>
  );
}

interface ListenProps {
  frame: Frame;
  read: ReadState;
  onHeard: () => void;
  onNext: () => void;
}

/** Board P06a: the app reads the lesson's lines, when the child asks, as often as they ask. */
export function BookBoard({ frame, read, onHeard, onNext }: ListenProps) {
  const { t } = useTranslation();
  const { speaker } = frame;
  const [playing, setPlaying] = useState(false);
  const lines = readLines(frame.pkg.lesson).map((line): Utterance => ({ kind: 'sentence', text: line.text }));

  const play = () => {
    setPlaying(true);
    speaker.say(lines, () => {
      setPlaying(false);
      onHeard();
    });
  };
  const stop = () => {
    speaker.stop();
    setPlaying(false);
  };
  // «Άκου ξανά» speaks over the page; the page is then no longer being read.
  const quietFrame: Frame = {
    ...frame,
    onRepeat: () => {
      setPlaying(false);
      frame.onRepeat();
    },
  };
  return (
    <ReadBoard name="book" frame={quietFrame} title={t('lesson.read.listenTitle')} go={readStepDone('listen', read) && <GoButton onPress={onNext} />}>
      {lines.length === 0 ? null : playing ? (
        <RoundButton tone="playLarge" icon="stop" label={t('lesson.read.stopPage')} caption={t('lesson.read.stopPage')} onPress={stop} />
      ) : (
        <RoundButton tone="playLarge" icon="start" label={t('lesson.read.listenPage')} caption={t('lesson.read.listenPage')} onPress={play} />
      )}
    </ReadBoard>
  );
}

interface TogetherProps {
  frame: Frame;
  read: ReadState;
  /** The stage after this one, once every line has been read. */
  next: Stage | 'end' | null;
  onRead: (line: number) => void;
  onNext: () => void;
}

/** How many lines are on the table at once: the one being read and the one before or after it. */
const LINES_SHOWN = 2;

/**
 * Board P06b: the child and a grown-up read the lines in turns. The line
 * whose turn it is lies large on the table; whoever read it touches it, and
 * the turn passes. The app does not listen and does not judge the reading.
 */
export function TogetherBoard({ frame, read, next, onRead, onNext }: TogetherProps) {
  const { t } = useTranslation();
  const { child } = frame.pkg;
  const lines = readLines(frame.pkg.lesson);
  const turn = readTurn(read);
  const first = Math.max(0, Math.min((turn ?? lines.length) - 1, lines.length - LINES_SHOWN));
  return (
    <ReadBoard name="together" frame={frame} title={t('lesson.read.togetherTitle')} go={next && <GoButton onPress={onNext} />}>
      <ol className={styles.turns} aria-label={t('lesson.read.lines')}>
        {lines.slice(first, first + LINES_SHOWN).map((line, offset) => {
          const index = first + offset;
          const current = index === turn;
          const who = line.reader === 'helper' ? t('lesson.read.helper') : current ? t('lesson.read.yourTurn') : t('lesson.read.you');
          const content = (
            <>
              <span className={cx(styles.reader, line.reader === 'helper' && styles.readerHelper)} aria-hidden="true">
                {line.reader === 'helper' ? t('lesson.read.helperInitial') : <TokenMark shape={child.token} colour="var(--ink)" size={22} />}
              </span>
              <span className={styles.who}>{who}</span>
              <span className={styles.turnText} lang="el">
                {line.text}
              </span>
            </>
          );
          return (
            <li key={index} data-line={index} data-state={current ? 'current' : index < (turn ?? lines.length) ? 'read' : 'waiting'}>
              {current ? (
                <button type="button" className={cx(styles.turn, styles.turnCurrent)} aria-current="step" onClick={() => onRead(index)}>
                  {content}
                </button>
              ) : (
                <div className={styles.turn}>{content}</div>
              )}
            </li>
          );
        })}
      </ol>
      <Voices frame={frame} />
    </ReadBoard>
  );
}

type VoiceStatus = 'none' | 'recording' | 'kept' | 'refused' | 'unavailable';

/**
 * «Γράψε τις φωνές σας»: the family may record itself reading. The
 * microphone is open only between the two presses of this button. The
 * recording stays on this tablet; a new one takes the place of the old.
 */
function Voices({ frame }: { frame: Frame }) {
  const { t } = useTranslation();
  const { recording: store } = useTablet();
  const { speaker } = frame;
  const sound = frame.pkg.child.sound;
  const [recorder] = useState(() => deviceRecorder());
  const [status, setStatus] = useState<VoiceStatus>('none');
  const [kept, setKept] = useState<Recording | null>(null);
  const [hearing, setHearing] = useState(false);
  const player = useRef<{ audio: HTMLAudioElement; url: string } | null>(null);
  const listening = useRef(false);

  const silence = () => {
    const playing = player.current;
    if (!playing) return;
    playing.audio.pause();
    URL.revokeObjectURL(playing.url);
    player.current = null;
    setHearing(false);
  };

  const keep = (made: Recording | null) => {
    listening.current = false;
    if (!made) {
      setStatus(kept ? 'kept' : 'none');
      return;
    }
    setKept(made);
    setStatus('kept');
    store.keep(made).catch((error: unknown) => console.error(error));
  };

  useEffect(() => {
    let current = true;
    void store.load().then((found) => {
      if (!current || !found) return;
      setKept(found);
      setStatus((now) => (now === 'none' ? 'kept' : now));
    });
    return () => {
      current = false;
      // Walking on closes the microphone. What was recorded until then is kept.
      if (listening.current) void recorder.stop().then((made) => made && store.keep(made).catch((error: unknown) => console.error(error)));
      const playing = player.current;
      if (playing) {
        playing.audio.pause();
        URL.revokeObjectURL(playing.url);
      }
    };
    // Read once, when the board comes up.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const press = async () => {
    if (status === 'recording') {
      keep(await recorder.stop());
      return;
    }
    // The app's own voice is not part of the family's recording.
    speaker.stop();
    silence();
    const started = await recorder.start(keep);
    listening.current = started === 'recording';
    setStatus(started);
  };

  const hear = () => {
    if (hearing) {
      silence();
      return;
    }
    if (!kept) return;
    speaker.stop();
    const url = URL.createObjectURL(kept.sound);
    const audio = new Audio(url);
    audio.volume = sound === 'low' ? 0.4 : 1;
    audio.onended = silence;
    audio.onerror = silence;
    player.current = { audio, url };
    setHearing(true);
    audio.play().catch(silence);
  };

  const caption = { none: t('lesson.read.record'), recording: t('lesson.read.recording'), kept: t('lesson.read.kept'), refused: t('lesson.read.refused'), unavailable: t('lesson.read.unavailable') }[status];
  return (
    <div className={styles.voices} data-voices={status}>
      {status !== 'unavailable' &&
        (status === 'recording' ? (
          <RoundButton tone="recording" icon="stop" label={t('lesson.read.stopLabel')} onPress={() => void press()} />
        ) : (
          <RoundButton tone="record" icon="mic" label={status === 'kept' ? t('lesson.read.again') : t('lesson.read.recordLabel')} onPress={() => void press()} />
        ))}
      {status === 'kept' && sound !== 'off' && (
        <RoundButton tone="paper" icon={hearing ? 'stop' : 'start'} label={hearing ? t('lesson.read.stopPage') : t('lesson.read.hear')} onPress={hear} />
      )}
      <span className={styles.voicesCaption} role="status">
        {caption}
      </span>
    </div>
  );
}
