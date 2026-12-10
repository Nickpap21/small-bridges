import { describe, expect, it } from 'vitest';
import { parseLessonRow, type CurriculumLesson, type LessonRow } from '../curriculum/lesson';
import { CLIP_MAX_BYTES, VOICE_CLIPS_AT_MOST, clipLooksRight, lessonVoice, readClipType, readVoice, readVoiceClip, voiceItem, voiceKey, voiceToRecord } from './voice';

const row: LessonRow = {
  id: 'papi',
  unit: '1',
  order: '1',
  word: 'παπί',
  article: 'το',
  genitive: 'του παπιού',
  syllables: 'πα-πί',
  goal: 'Διαβάζω «πα» και «πί». Τα ενώνω και γράφω «παπί».',
  new_letters: 'π α ι',
  other_words: 'πίτα, πανί',
  extra_syllable: 'τα',
  extra_letters: 'τ ν',
  read_together: 'Πα πα πα / Πι πι πι',
  pages: '10-11',
  object: 'duck',
};

function lesson(): CurriculumLesson {
  const parsed = parseLessonRow(row, { objectIds: ['duck'] });
  if (!parsed.ok) throw new Error('test lesson is invalid');
  return parsed.lesson;
}

const HASH = 'a'.repeat(64);
const clip = (kind: string, text: string, more: Record<string, unknown> = {}) => ({ kind, text, clip: HASH, type: 'audio/webm', size: 2000, ...more });

describe('what a voice clip is of', () => {
  it('is a letter, a syllable or a word in small Greek letters', () => {
    expect(voiceItem('letter', 'π')).toEqual({ kind: 'letter', text: 'π', key: 'letter:π' });
    expect(voiceItem('syllable', 'πα')).toEqual({ kind: 'syllable', text: 'πα', key: 'syllable:πα' });
    expect(voiceItem('word', 'παπί')).toEqual({ kind: 'word', text: 'παπί', key: 'word:παπί' });
  });

  it('is never a sentence, another script, or more than one letter for a letter', () => {
    expect(voiceItem('sentence', 'το παπί')).toBeNull();
    expect(voiceItem('word', 'το παπί')).toBeNull();
    expect(voiceItem('word', 'duck')).toBeNull();
    expect(voiceItem('word', '<b>')).toBeNull();
    expect(voiceItem('letter', 'πα')).toBeNull();
    expect(voiceItem('letter', '')).toBeNull();
    expect(voiceItem('word', 'α'.repeat(40))).toBeNull();
    expect(voiceItem('word', 7)).toBeNull();
    expect(voiceItem(null, 'π')).toBeNull();
  });

  it('gives a letter one clip whether or not it carries an accent, and whichever sigma it is', () => {
    expect(voiceItem('letter', 'ί')?.key).toBe('letter:ι');
    expect(voiceItem('letter', 'ι')?.key).toBe('letter:ι');
    expect(voiceItem('letter', 'ς')?.key).toBe('letter:σ');
    // It is still shown as the lesson writes it.
    expect(voiceItem('letter', 'ί')?.text).toBe('ί');
  });

  it('keeps the accent of a syllable and of a word: «πότε» and «ποτέ» are two words', () => {
    expect(voiceItem('word', 'πότε')?.key).not.toBe(voiceItem('word', 'ποτέ')?.key);
    expect(voiceItem('syllable', 'πί')?.key).toBe('syllable:πί');
  });

  it('finds the clip for something the app says; a sentence has none', () => {
    expect(voiceKey({ kind: 'letter', text: 'ί' })).toBe('letter:ι');
    expect(voiceKey({ kind: 'word', text: 'παπί' })).toBe('word:παπί');
    expect(voiceKey({ kind: 'sentence', text: 'Το παπί κολυμπά.' })).toBeNull();
  });
});

describe('what a guardian is asked to record for a lesson', () => {
  it('is each letter once, each syllable once, then the word, as the lesson writes them', () => {
    expect(voiceToRecord(lesson()).map(({ kind, text }) => `${kind} ${text}`)).toEqual(['letter π', 'letter α', 'letter ί', 'syllable πα', 'syllable πί', 'word παπί']);
  });

  it('asks once for a letter or a syllable that comes twice', () => {
    const parsed = parseLessonRow({ ...row, id: 'patata', word: 'πατάτα', syllables: 'πα-τά-τα', genitive: '', other_words: 'πίτα, πανί', extra_syllable: 'πι', extra_letters: 'ν ι' }, { objectIds: ['duck'] });
    if (!parsed.ok) throw new Error('test lesson is invalid');
    expect(voiceToRecord(parsed.lesson).map(({ text }) => text)).toEqual(['π', 'α', 'τ', 'πα', 'τά', 'τα', 'πατάτα']);
  });
});

describe('a clip as it is kept', () => {
  it('is read with its fingerprint, kind of file and size', () => {
    expect(readVoiceClip(clip('letter', 'π'))).toEqual({ kind: 'letter', text: 'π', key: 'letter:π', clip: HASH, type: 'audio/webm', size: 2000 });
  });

  it('is not read when anything about it is off', () => {
    expect(readVoiceClip(clip('letter', 'π', { clip: 'abc' }))).toBeNull();
    expect(readVoiceClip(clip('letter', 'π', { clip: 'G'.repeat(64) }))).toBeNull();
    expect(readVoiceClip(clip('letter', 'π', { type: 'text/html' }))).toBeNull();
    expect(readVoiceClip(clip('letter', 'π', { size: 0 }))).toBeNull();
    expect(readVoiceClip(clip('letter', 'π', { size: CLIP_MAX_BYTES + 1 }))).toBeNull();
    expect(readVoiceClip(clip('letter', 'π', { size: 1.5 }))).toBeNull();
    expect(readVoiceClip(clip('sentence', 'π'))).toBeNull();
    expect(readVoiceClip('letter:π')).toBeNull();
  });

  it('never trusts a key that was written down: the key comes from the kind and the text', () => {
    expect(readVoiceClip({ ...clip('letter', 'ί'), key: 'word:παπί' })?.key).toBe('letter:ι');
  });

  it('knows the kinds of sound file a browser records, with or without the codec named', () => {
    expect(readClipType('audio/webm;codecs=opus')).toBe('audio/webm');
    expect(readClipType('audio/mp4; codecs="mp4a.40.2"')).toBe('audio/mp4');
    expect(readClipType('AUDIO/OGG')).toBe('audio/ogg');
    expect(readClipType('audio/wav')).toBeNull();
    expect(readClipType('text/html')).toBeNull();
    expect(readClipType(undefined)).toBeNull();
  });

  it('checks that a file begins the way its kind of file begins', () => {
    const bytes = (...start: number[]) => new Uint8Array([...start, ...new Array<number>(32).fill(0)]);
    expect(clipLooksRight('audio/webm', bytes(0x1a, 0x45, 0xdf, 0xa3))).toBe(true);
    expect(clipLooksRight('audio/ogg', bytes(0x4f, 0x67, 0x67, 0x53))).toBe(true);
    expect(clipLooksRight('audio/mp4', bytes(0, 0, 0, 0x1c, 0x66, 0x74, 0x79, 0x70))).toBe(true);
    expect(clipLooksRight('audio/webm', bytes(0x3c, 0x68, 0x74, 0x6d, 0x6c))).toBe(false);
    expect(clipLooksRight('audio/mp4', bytes(0x1a, 0x45, 0xdf, 0xa3))).toBe(false);
    expect(clipLooksRight('audio/ogg', new Uint8Array(2))).toBe(false);
  });
});

describe('a family’s voice', () => {
  it('is read as a list in a fixed order, one clip for each thing said', () => {
    const voice = readVoice([clip('word', 'παπί'), clip('letter', 'π'), clip('letter', 'π', { clip: 'b'.repeat(64) }), 'nonsense', clip('word', 'duck')]);
    expect(voice.map(({ key }) => key)).toEqual(['letter:π', 'word:παπί']);
    // The later of two for the same thing is the one kept.
    expect(voice[0]?.clip).toBe('b'.repeat(64));
  });

  it('is empty when it is not a list, and never longer than a family may keep', () => {
    expect(readVoice(null)).toEqual([]);
    expect(readVoice({ 0: clip('letter', 'π') })).toEqual([]);
    const alphabet = [...'αβγδεζηθικλμνξοπρστυφχψω'];
    const many = alphabet.flatMap((a) => alphabet.map((b) => clip('syllable', a + b)));
    expect(many.length).toBeGreaterThan(VOICE_CLIPS_AT_MOST);
    expect(readVoice(many)).toHaveLength(VOICE_CLIPS_AT_MOST);
  });
});

describe('the clips that travel with a lesson', () => {
  const family = readVoice([clip('letter', 'π'), clip('letter', 'ι'), clip('letter', 'τ'), clip('letter', 'ω'), clip('syllable', 'πα'), clip('syllable', 'τα'), clip('syllable', 'μα'), clip('word', 'παπί'), clip('word', 'πίτα'), clip('word', 'μαμά')]);

  it('are the family’s clips for whatever this lesson can say, right or wrong, and no others', () => {
    // Its own syllables and word, and the cards that do not belong, which are said too when touched.
    // Every letter: the keyboard has them all, and each says itself when pressed.
    expect(lessonVoice(lesson(), family).map(({ key }) => key)).toEqual(['letter:ι', 'letter:π', 'letter:τ', 'letter:ω', 'syllable:πα', 'syllable:τα', 'word:πίτα', 'word:παπί']);
  });

  it('are none when the family recorded nothing', () => {
    expect(lessonVoice(lesson(), [])).toEqual([]);
  });
});
