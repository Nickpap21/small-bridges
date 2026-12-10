import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Utterance } from '@small-bridges/domain';
import { SILENT_BEAT, deviceVoice, familyVoice, type ClipPlayer, type Speaker, type SpeechEngine } from './speaker';

function engine(voices: { lang: string; name: string }[] = [{ lang: 'en-US', name: 'Samantha' }, { lang: 'el-GR', name: 'Melina' }]) {
  const log: string[] = [];
  /** What the device is saying or about to say, oldest first. */
  const queue: SpeechSynthesisUtterance[] = [];
  const fake: SpeechEngine = {
    synth: {
      speak: (utterance) => {
        queue.push(utterance);
        log.push(`say ${utterance.text} | ${utterance.lang} | ${utterance.voice?.name ?? 'default'} | rate ${utterance.rate} | volume ${utterance.volume}`);
      },
      // Like a browser: what was being said is reported as ended (or failed) when it is cut off.
      cancel: () => {
        log.push('stop');
        for (const cut of queue.splice(0)) cut.onerror?.({} as SpeechSynthesisErrorEvent);
      },
      getVoices: () => voices as SpeechSynthesisVoice[],
    },
    utterance: (text) => ({ text, lang: '', voice: null, rate: 1, volume: 1 }) as SpeechSynthesisUtterance,
  };
  /** The device finishes the oldest thing it was saying. */
  const finishOne = () => queue.shift()?.onend?.({} as SpeechSynthesisEvent);
  return { fake, log, finishOne };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('the device voice', () => {
  it('says syllables, words and sentences in Greek, slowly, with a Greek voice when the tablet has one', () => {
    const { fake, log } = engine();
    deviceVoice('normal', fake).say([
      { kind: 'syllable', text: 'πί' },
      { kind: 'word', text: 'παπί' },
    ]);
    expect(log).toEqual(['stop', 'say πί | el-GR | Melina | rate 0.8 | volume 1', 'say παπί | el-GR | Melina | rate 0.8 | volume 1']);
  });

  it('asks for Greek even when no Greek voice is listed yet', () => {
    const { fake, log } = engine([]);
    deviceVoice('normal', fake).say([{ kind: 'word', text: 'παπί' }]);
    expect(log.at(-1)).toBe('say παπί | el-GR | default | rate 0.8 | volume 1');
  });

  it('stops what it was saying before it says something new', () => {
    const { fake, log } = engine();
    const voice = deviceVoice('normal', fake);
    voice.say([{ kind: 'word', text: 'πίτα' }]);
    voice.say([{ kind: 'word', text: 'παπί' }]);
    expect(log.filter((line) => line === 'stop')).toHaveLength(2);
    expect(log.indexOf('stop', 1)).toBeLessThan(log.findIndex((line) => line.startsWith('say παπί')));
  });

  it('can also wait its turn: what is added is said after what is being said', () => {
    const { fake, log } = engine();
    const voice = deviceVoice('normal', fake);
    voice.say([{ kind: 'word', text: 'παπί' }]);
    voice.add([{ kind: 'sentence', text: 'Έφτιαξες τη λέξη.' }]);
    expect(log.map((line) => line.split(' | ')[0])).toEqual(['stop', 'say παπί', 'say Έφτιαξες τη λέξη.']);
  });

  it('is quieter on «Χαμηλά»', () => {
    const { fake, log } = engine();
    deviceVoice('low', fake).say([{ kind: 'word', text: 'παπί' }]);
    expect(log.at(-1)).toContain('volume 0.4');
  });

  it('says nothing at all on «Χωρίς», and nothing where the browser has no voice', () => {
    const { fake, log } = engine();
    deviceVoice('off', fake).say([{ kind: 'word', text: 'παπί' }]);
    expect(log).toEqual([]);
    expect(() => deviceVoice('normal', null).say([{ kind: 'word', text: 'παπί' }])).not.toThrow();
  });

  it('tells when the last thing has been said to the end, once', () => {
    const { fake, finishOne } = engine();
    const done = vi.fn();
    deviceVoice('normal', fake).say(
      [
        { kind: 'syllable', text: 'πα' },
        { kind: 'syllable', text: 'πί' },
      ],
      done,
    );
    finishOne();
    expect(done).not.toHaveBeenCalled();
    finishOne();
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('does not report an end for speech that was stopped or replaced', () => {
    const { fake, finishOne } = engine();
    const voice = deviceVoice('normal', fake);
    const first = vi.fn();
    const second = vi.fn();
    voice.say([{ kind: 'word', text: 'πίτα' }], first);
    voice.say([{ kind: 'word', text: 'παπί' }], second);
    finishOne();
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);

    const third = vi.fn();
    voice.say([{ kind: 'word', text: 'πανί' }], third);
    voice.stop();
    expect(third).not.toHaveBeenCalled();
  });

  it('carries on when the device fails to speak or never says it has finished', () => {
    vi.useFakeTimers();
    const { fake } = engine();
    const failed = vi.fn();
    const voice = deviceVoice('normal', {
      ...fake,
      utterance: (text) => {
        const utterance = fake.utterance(text);
        queueMicrotask(() => utterance.onerror?.({} as SpeechSynthesisErrorEvent));
        return utterance;
      },
    });
    voice.say([{ kind: 'word', text: 'παπί' }], failed);
    return Promise.resolve().then(() => {
      expect(failed).toHaveBeenCalledTimes(1);
      const silent = vi.fn();
      deviceVoice('normal', fake).say([{ kind: 'word', text: 'παπί' }], silent);
      vi.advanceTimersByTime(60_000);
      expect(silent).toHaveBeenCalledTimes(1);
    });
  });

  it('keeps a steady, silent beat with the sound off, and stops it when asked', () => {
    vi.useFakeTimers();
    const { fake } = engine();
    const voice = deviceVoice('off', fake);
    const done = vi.fn();
    voice.say([{ kind: 'syllable', text: 'πα' }], done);
    vi.advanceTimersByTime(SILENT_BEAT - 1);
    expect(done).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(done).toHaveBeenCalledTimes(1);

    const stopped = vi.fn();
    voice.say([{ kind: 'syllable', text: 'πί' }], stopped);
    voice.stop();
    vi.advanceTimersByTime(SILENT_BEAT * 2);
    expect(stopped).not.toHaveBeenCalled();
  });

  it('does not try to say a single letter: the device would say its name, not its sound', () => {
    const { fake, log } = engine();
    deviceVoice('normal', fake).say([{ kind: 'letter', text: 'π' }]);
    expect(log).toEqual(['stop']);
  });
});

describe('the family’s voice', () => {
  const letter = (text: string): Utterance => ({ kind: 'letter', text });
  const syllable = (text: string): Utterance => ({ kind: 'syllable', text });
  const word = (text: string): Utterance => ({ kind: 'word', text });
  const sentence = (text: string): Utterance => ({ kind: 'sentence', text });
  const sound = (name: string) => new Blob([name], { type: 'audio/webm' });

  /** The device's own voice and the clip player, each noting what it was asked and ending when the test says so. */
  function stage() {
    const log: string[] = [];
    let deviceDone: (() => void) | undefined;
    let clipEnded: ((played: boolean) => void) | undefined;
    const device: Speaker = {
      say(utterances, done) {
        log.push(`device: ${utterances.map(({ text }) => text).join(' + ')}`);
        deviceDone = done;
      },
      add: (utterances) => void log.push(`device adds: ${utterances.map(({ text }) => text).join(' + ')}`),
      stop: () => {
        deviceDone = undefined;
      },
    };
    const player: ClipPlayer = {
      play(clip, volume, ended) {
        void clip.text().then((name) => log.push(`…was ${name}`));
        log.push(`clip at ${volume}`);
        clipEnded = ended;
      },
      stop: () => {
        clipEnded = undefined;
      },
    };
    return {
      log,
      device,
      player,
      deviceEnds: () => {
        const done = deviceDone;
        deviceDone = undefined;
        done?.();
      },
      clipEnds: (played = true) => {
        const ended = clipEnded;
        clipEnded = undefined;
        ended?.(played);
      },
    };
  }

  it('plays the guardian’s clip where there is one, and lets the device say the rest, in order', () => {
    const { log, device, player, clipEnds, deviceEnds } = stage();
    const voice = familyVoice('normal', new Map([['syllable:πα', sound('pa')]]), device, player);
    voice.say([syllable('πα'), syllable('πί'), word('παπί')]);
    expect(log).toEqual(['clip at 1']);
    clipEnds();
    expect(log).toEqual(['clip at 1', 'device: πί + παπί']);
    deviceEnds();
    expect(log).toHaveLength(2);
  });

  it('finds a letter’s clip whether or not the letter carries its accent', () => {
    const { log, device, player } = stage();
    familyVoice('normal', new Map([['letter:ι', sound('i')]]), device, player).say([letter('ί')]);
    expect(log).toEqual(['clip at 1']);
  });

  it('never plays a clip for a sentence', () => {
    const { log, device, player } = stage();
    familyVoice('normal', new Map([['word:παπί', sound('papi')]]), device, player).say([sentence('παπί')]);
    expect(log).toEqual(['device: παπί']);
  });

  it('is quieter on «Χαμηλά»', () => {
    const { log, device, player } = stage();
    familyVoice('low', new Map([['word:παπί', sound('papi')]]), device, player).say([word('παπί')]);
    expect(log).toEqual(['clip at 0.4']);
  });

  it('lets the device say what a clip could not: nothing is skipped and nothing else is heard', () => {
    const { log, device, player, clipEnds, deviceEnds } = stage();
    const done = vi.fn();
    familyVoice('normal', new Map([['word:παπί', sound('papi')]]), device, player).say([word('παπί'), sentence('Μπράβο.')], done);
    clipEnds(false);
    expect(log).toEqual(['clip at 1', 'device: παπί']);
    deviceEnds();
    expect(log.at(-1)).toBe('device: Μπράβο.');
    expect(done).not.toHaveBeenCalled();
    deviceEnds();
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('tells when the last thing has been said to the end, once, whoever said it', () => {
    const { device, player, clipEnds, deviceEnds } = stage();
    const voice = familyVoice('normal', new Map([['syllable:πί', sound('pi')]]), device, player);
    const done = vi.fn();
    voice.say([syllable('πα'), syllable('πί')], done);
    deviceEnds();
    expect(done).not.toHaveBeenCalled();
    clipEnds();
    expect(done).toHaveBeenCalledTimes(1);
    clipEnds();
    deviceEnds();
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('stops what it was saying before it says something new, and reports no end for what was cut', () => {
    const { log, device, player, clipEnds } = stage();
    const voice = familyVoice('normal', new Map([['word:πίτα', sound('pita')], ['word:παπί', sound('papi')]]), device, player);
    const first = vi.fn();
    const second = vi.fn();
    voice.say([word('πίτα'), sentence('ένα')], first);
    voice.say([word('παπί')], second);
    expect(log).toEqual(['clip at 1', 'clip at 1']);
    clipEnds();
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
    expect(log).toHaveLength(2);

    const third = vi.fn();
    voice.say([word('παπί')], third);
    voice.stop();
    clipEnds();
    expect(third).not.toHaveBeenCalled();
  });

  it('can also wait its turn: what is added is said after what is being said', () => {
    const { log, device, player, clipEnds, deviceEnds } = stage();
    const voice = familyVoice('normal', new Map([['word:παπί', sound('papi')]]), device, player);
    voice.say([word('παπί')]);
    voice.add([sentence('Έφτιαξες τη λέξη.')]);
    expect(log).toEqual(['clip at 1']);
    clipEnds();
    expect(log.at(-1)).toBe('device: Έφτιαξες τη λέξη.');
    deviceEnds();
    // With nothing being said, what is added is said at once.
    voice.add([word('παπί')]);
    expect(log.at(-1)).toBe('clip at 1');
  });

  it('is the device’s voice and nothing more when the family recorded nothing, the sound is off, or clips cannot be played here', () => {
    const { device, player } = stage();
    expect(familyVoice('normal', new Map(), device, player)).toBe(device);
    expect(familyVoice('off', new Map([['word:παπί', sound('papi')]]), device, player)).toBe(device);
    expect(familyVoice('normal', new Map([['word:παπί', sound('papi')]]), device, null)).toBe(device);
  });
});
