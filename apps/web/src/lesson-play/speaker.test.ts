import { afterEach, describe, expect, it, vi } from 'vitest';
import { SILENT_BEAT, deviceVoice, type SpeechEngine } from './speaker';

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
