import type { SoundLevel, Utterance } from '@small-bridges/domain';

/**
 * The app's voice. It says letters, syllables, words and sentences, one after
 * the other, and that is every sound the app can make.
 */
export interface Speaker {
  /** Stops whatever is being said and says this instead, so speech never piles up behind the child. */
  say(utterances: readonly Utterance[]): void;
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

export const silence: Speaker = { say: () => undefined, add: () => undefined, stop: () => undefined };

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
  if (level === 'off' || !engine) return silence;
  const { synth } = engine;
  const add = (utterances: readonly Utterance[]) => {
    const greek = synth.getVoices().find((voice) => voice.lang.toLowerCase().startsWith('el'));
    for (const { kind, text } of utterances) {
      if (kind === 'letter') continue;
      const utterance = engine.utterance(text);
      utterance.lang = 'el-GR';
      if (greek) utterance.voice = greek;
      utterance.rate = RATE;
      utterance.volume = VOLUME[level];
      synth.speak(utterance);
    }
  };
  return {
    say(utterances) {
      synth.cancel();
      add(utterances);
    },
    add,
    stop: () => synth.cancel(),
  };
}
