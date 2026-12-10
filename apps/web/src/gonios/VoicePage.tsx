import { LONGEST_CLIP_MS, voiceToRecord, type VoiceClip, type VoiceItem } from '@small-bridges/domain';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useParams } from 'react-router';
import { useAccount, useFamily, useTablet } from '../app/tablet';
import { findLesson } from '../content/bundled';
import { deviceRecorder, type Recording } from '../lesson-play/recorder';
import { browserPlayer } from '../lesson-play/speaker';
import { Icon } from '../ui/Icon';
import { FlowShell } from '../ui/notebook';
import { CHILD_PATH } from './ChildName';
import styles from './pages.module.css';
import { LESSONS_PATH, preparePath } from './prepare-path';

export const voicePath = (lessonId: string) => `/gonios/mathimata/${lessonId}/foni`;

type Problem = 'refused' | 'unavailable' | 'unusable';

/**
 * Board G08: the guardian's own voice for the letters, the syllables and the
 * word of one lesson. Opened from «Το παιδί» it is about the lesson that is
 * on this device; opened from a lesson, about that lesson.
 *
 * The microphone is on only between the press that starts a recording and
 * the press that ends it. The design draws the two resting states of a row;
 * the state while recording, the way to remove a clip and what is said when
 * the microphone is closed are derived from it.
 */
export function VoicePage() {
  const { t } = useTranslation();
  const { lessonId } = useParams();
  const { child, lesson: onDevice } = useTablet();
  const { voice } = useFamily();
  const account = useAccount();
  const entry = lessonId === undefined ? undefined : findLesson(lessonId);
  const lesson = lessonId === undefined ? onDevice.lesson : entry?.lesson;

  const recorder = useMemo(() => deviceRecorder(undefined, LONGEST_CLIP_MS), []);
  const player = useMemo(() => browserPlayer(), []);
  const [busy, setBusy] = useState<{ key: string; doing: 'asking' | 'recording' | 'keeping' } | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const here = useRef(true);

  // Leaving the page ends a recording that was running and lets the microphone go. Nothing of it is kept.
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
      void recorder.stop();
      player?.stop();
    };
  }, [recorder, player]);

  if (!lesson) return <Navigate to={LESSONS_PATH} replace />;

  const keep = async (item: VoiceItem, recording: Recording | null) => {
    if (!here.current) return;
    setBusy({ key: item.key, doing: 'keeping' });
    const kept = recording !== null && (await voice.record(item, recording));
    if (!here.current) return;
    setBusy(null);
    setProblem(kept ? null : 'unusable');
  };

  const press = async (item: VoiceItem) => {
    if (busy) {
      if (busy.key === item.key && busy.doing === 'recording') await keep(item, await recorder.stop());
      return;
    }
    player?.stop();
    setProblem(null);
    setBusy({ key: item.key, doing: 'asking' });
    // A recording that runs too long is ended for the guardian and kept like any other.
    const started = await recorder.start((cut) => void keep(item, cut));
    if (!here.current) return void recorder.stop();
    if (started === 'recording') {
      setBusy({ key: item.key, doing: 'recording' });
    } else {
      setBusy(null);
      setProblem(started);
    }
  };

  const play = async (clip: VoiceClip) => {
    const sound = await voice.sound(clip);
    if (sound && here.current) player?.play(sound, 1, () => undefined);
  };

  const remove = (item: VoiceItem) => {
    player?.stop();
    void voice.forget(item).catch((error: unknown) => console.error(error));
  };

  return (
    <div className={styles.desk}>
      <FlowShell
        title={lessonId === undefined ? t('voice.cover') : t('voice.coverLesson', { word: lesson.word })}
        back={lessonId === undefined ? CHILD_PATH : preparePath(lesson.id, 'ready')}
        backLabel={t('prepare.back')}
      >
        <h1 className={styles.title}>{t(`voice.title.${lesson.article}`, { word: lesson.word })}</h1>
        <p className={styles.voiceLead}>{t(`voice.lead.${child.name.article}`, { name: child.name.nominative })}</p>
        <ul className={styles.voiceList} aria-label={t('voice.list')}>
          {voiceToRecord(lesson).map((item) => {
            const clip = voice.clips.find((one) => one.key === item.key);
            const doing = busy?.key === item.key ? busy.doing : null;
            const recording = doing === 'recording';
            return (
              <li key={item.key} className={styles.voiceRow} data-voice={item.key}>
                <span className={styles.voiceCard}>{item.text}</span>
                <span className={styles.voiceState}>
                  <span className={styles.voiceLabel} aria-live="polite">
                    {recording || doing === 'keeping' ? (
                      t(recording ? 'voice.recording' : 'voice.keeping')
                    ) : clip ? (
                      <>
                        <span className={styles.voiceCheck}>
                          <Icon name="check" size={18} strokeWidth={2.8} />
                        </span>
                        {t('voice.mine')}
                      </>
                    ) : (
                      <span className={styles.voiceNone}>{t(item.kind === 'letter' ? 'voice.silent' : 'voice.device')}</span>
                    )}
                  </span>
                  {clip && !doing && (
                    <button type="button" className={styles.voiceRemove} aria-label={t('voice.removeLabel', { text: item.text })} disabled={busy !== null} onClick={() => remove(item)}>
                      {t('voice.remove')}
                    </button>
                  )}
                </span>
                {clip && !doing && (
                  <button type="button" className={styles.voicePlay} aria-label={t('voice.play', { text: item.text })} disabled={busy !== null} onClick={() => void play(clip)}>
                    <Icon name="start" size={20} />
                  </button>
                )}
                <button
                  type="button"
                  className={styles.voiceMic}
                  aria-label={t(recording ? 'voice.stop' : 'voice.record', { text: item.text })}
                  aria-pressed={recording}
                  disabled={busy !== null && !recording}
                  onClick={() => void press(item)}
                >
                  <Icon name={recording ? 'stop' : 'mic'} size={22} />
                </button>
              </li>
            );
          })}
        </ul>
        {problem && (
          <p className={styles.hint} role="status">
            {t(`voice.problems.${problem}`)}
          </p>
        )}
        <p className={styles.hint}>{t('voice.letters')}</p>
        <p className={styles.hint}>{t(account.email === null ? 'voice.keptHere' : 'voice.keptAccount')}</p>
      </FlowShell>
    </div>
  );
}
