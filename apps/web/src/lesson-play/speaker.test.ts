import { describe, expect, it } from 'vitest';
import { deviceVoice, silence, type SpeechEngine } from './speaker';

function engine(voices: { lang: string; name: string }[] = [{ lang: 'en-US', name: 'Samantha' }, { lang: 'el-GR', name: 'Melina' }]) {
  const log: string[] = [];
  const fake: SpeechEngine = {
    synth: {
      speak: (utterance) => log.push(`say ${utterance.text} | ${utterance.lang} | ${utterance.voice?.name ?? 'default'} | rate ${utterance.rate} | volume ${utterance.volume}`),
      cancel: () => log.push('stop'),
      getVoices: () => voices as SpeechSynthesisVoice[],
    },
    utterance: (text) => ({ text, lang: '', voice: null, rate: 1, volume: 1 }) as SpeechSynthesisUtterance,
  };
  return { fake, log };
}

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
    expect(deviceVoice('normal', null)).toBe(silence);
  });

  it('does not try to say a single letter: the device would say its name, not its sound', () => {
    const { fake, log } = engine();
    deviceVoice('normal', fake).say([{ kind: 'letter', text: 'π' }]);
    expect(log).toEqual(['stop']);
  });
});
