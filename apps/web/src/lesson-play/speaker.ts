import { voiceKey, type SoundLevel, type Utterance } from '@small-bridges/domain';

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

/** Plays one recorded clip at a time. The part of the browser the guardian's voice uses; passed in so it can be tested. */
export interface ClipPlayer {
  /** Plays this sound from its start. `ended` is called once: true when it played to its end, false when it could not be played. */
  play(sound: Blob, volume: number, ended: (played: boolean) => void): void;
  /** Stops what is playing. Its `ended` is not called. */
  stop(): void;
}

/** A clip is a second or two. One that has not ended after this long never will; the app carries on. */
const CLIP_NEVER_ENDED = 15_000;

/** The browser's own player for recorded clips, or null where there is none. */
export function browserPlayer(): ClipPlayer | null {
  if (typeof Audio === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return null;
  // One player for every clip: a tablet that let it play once lets it play again.
  let audio: HTMLAudioElement | null = null;
  let address: string | null = null;
  let overdue: ReturnType<typeof setTimeout> | undefined;
  const stop = () => {
    clearTimeout(overdue);
    if (audio) {
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
    }
    if (address) URL.revokeObjectURL(address);
    address = null;
  };
  return {
    play(sound, volume, ended) {
      stop();
      const player = (audio ??= new Audio());
      let told = false;
      const tell = (played: boolean) => {
        if (told) return;
        told = true;
        stop();
        ended(played);
      };
      address = URL.createObjectURL(sound);
      player.src = address;
      player.volume = volume;
      player.onended = () => tell(true);
      player.onerror = () => tell(false);
      overdue = setTimeout(() => tell(true), CLIP_NEVER_ENDED);
      // A tablet that cannot play this kind of file says so here; the device's own voice then says it.
      player.play().catch(() => tell(false));
    },
    stop,
  };
}

/**
 * The app's voice for a family that recorded its own (board G08, ADR 0017).
 * Where the guardian recorded a letter, a syllable or a word, the child
 * hears the guardian; everything else, and any clip that will not play, is
 * said by `device` exactly as before. Things are said one after the other,
 * in the order they were asked for, whoever says them.
 *
 * `sounds` holds the clips of the lesson, by the key of what each one says.
 */
export function familyVoice(level: SoundLevel, sounds: ReadonlyMap<string, Blob>, device: Speaker = deviceVoice(level), player: ClipPlayer | null = browserPlayer()): Speaker {
  if (level === 'off' || !player || sounds.size === 0) return device;
  const volume = VOLUME[level];

  /** What is left to say: a clip, or a run of things for the device, and what to do when a `say` has been said to its end. */
  type Step = { clip: Blob; instead: Utterance } | { run: Utterance[] } | { done: () => void };
  let waiting: Step[] = [];
  let busy = false;
  /** Which `say` is the current one; an end that arrives for an earlier one is ignored. */
  let turn = 0;

  const steps = (utterances: readonly Utterance[]): Step[] => {
    const list: Step[] = [];
    for (const utterance of utterances) {
      const key = voiceKey(utterance);
      const clip = key === null ? undefined : sounds.get(key);
      const last = list.at(-1);
      if (clip) list.push({ clip, instead: utterance });
      else if (last && 'run' in last) last.run.push(utterance);
      else list.push({ run: [utterance] });
    }
    return list;
  };

  const next = () => {
    const step = waiting.shift();
    if (!step) {
      busy = false;
      return;
    }
    busy = true;
    const mine = turn;
    const then = () => {
      if (mine === turn) next();
    };
    if ('done' in step) {
      step.done();
      then();
    } else if ('run' in step) {
      device.say(step.run, then);
    } else {
      player.play(step.clip, volume, (played) => {
        if (mine !== turn) return;
        if (played) next();
        else device.say([step.instead], then);
      });
    }
  };

  const stop = () => {
    turn += 1;
    waiting = [];
    busy = false;
    player.stop();
    device.stop();
  };

  return {
    say(utterances, done) {
      stop();
      waiting = [...steps(utterances), ...(done ? [{ done }] : [])];
      next();
    },
    add(utterances) {
      waiting.push(...steps(utterances));
      if (!busy) next();
    },
    stop,
  };
}
