import type { SoundLevel, Utterance } from '@small-bridges/domain';

/**
 * The app's voice. It says letters, syllables, words and sentences, one after
 * the other, and that is every sound the app can make.
 */
export interface Speaker {
  /**
   * Stops whatever is being said and says this instead, so speech never piles
   * up behind the child. `done` is called when the last of it has been said
   * to the end; it is not called if the speech is stopped or replaced first.
   */
  say(utterances: readonly Utterance[], done?: () => void): void;
  /** Says this after whatever is being said. Used when a new screen follows something the child just heard. */
  add(utterances: readonly Utterance[]): void;
  stop(): void;
}

/** The part of the browser's speech API the device voice uses; passed in so it can be tested. */
export interface SpeechEngine {
  synth: Pick<SpeechSynthesis, 'speak' | 'cancel' | 'getVoices'>;
  utterance(text: string): SpeechSynthesisUtterance;
}

const VOLUME: Record<Exclude<SoundLevel, 'off'>, number> = { low: 0.4, normal: 1 };

/** Slower than everyday speech, as a teacher reads to the class. */
const RATE = 0.8;

/** How long each thing "said" in silence lasts, so a chant keeps a steady beat with the sound off. */
export const SILENT_BEAT = 800;

/** How long to wait for a device that never reports the end of what it said, before carrying on. */
const NEVER_ENDED = 8000;

/**
 * The voice with the sound off, or on a tablet that has no voice. Nothing is
 * heard; what would have been said still takes its time, so anything that
 * waits for the end of speech (the chant, «Άκου τη σελίδα») moves at a calm pace.
 */
export function silentVoice(): Speaker {
  let waiting: ReturnType<typeof setTimeout> | undefined;
  const stop = () => clearTimeout(waiting);
  return {
    say(utterances, done) {
      stop();
      if (done) waiting = setTimeout(done, SILENT_BEAT * Math.max(1, utterances.length));
    },
    add: () => undefined,
    stop,
  };
}

function browserEngine(): SpeechEngine | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  return { synth: window.speechSynthesis, utterance: (text) => new SpeechSynthesisUtterance(text) };
}

/**
 * The voice built into the tablet, used until recorded clips exist. It reads
 * Greek syllables, words and sentences. It cannot say the sound of a single
 * letter (it would say the letter's name, «πι» for π, which is not what the
 * class says), so letters stay silent until a person has recorded them.
 */
export function deviceVoice(level: SoundLevel, engine: SpeechEngine | null = browserEngine()): Speaker {
  if (level === 'off' || !engine) return silentVoice();
  const { synth } = engine;
  /** Which `say` is the current one. Ends that arrive for an earlier one (stopping reports an end too) are ignored. */
  let turn = 0;
  let overdue: ReturnType<typeof setTimeout> | undefined;

  const add = (utterances: readonly Utterance[], done?: () => void) => {
    const greek = synth.getVoices().find((voice) => voice.lang.toLowerCase().startsWith('el'));
    const mine = turn;
    const finish = () => {
      clearTimeout(overdue);
      if (done && mine === turn) {
        turn += 1;
        done();
      }
    };
    const spoken = utterances.filter(({ kind }) => kind !== 'letter');
    spoken.forEach(({ text }, index) => {
      const utterance = engine.utterance(text);
      utterance.lang = 'el-GR';
      if (greek) utterance.voice = greek;
      utterance.rate = RATE;
      utterance.volume = VOLUME[level];
      if (done && index === spoken.length - 1) {
        // A voice that fails (no Greek on this tablet) has also come to its end.
        utterance.onend = finish;
        utterance.onerror = finish;
      }
      synth.speak(utterance);
    });
    if (done) overdue = setTimeout(finish, spoken.length === 0 ? SILENT_BEAT : NEVER_ENDED * spoken.length);
  };
  const stop = () => {
    turn += 1;
    clearTimeout(overdue);
    synth.cancel();
  };
  return {
    say(utterances, done) {
      stop();
      add(utterances, done);
    },
    add: (utterances) => add(utterances),
    stop,
  };
}
