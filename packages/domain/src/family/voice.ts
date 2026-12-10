import type { CurriculumLesson } from '../curriculum/lesson';
import { isRecord } from '../curriculum/shapes';

/**
 * A guardian's own voice (board G08, ADR 0017). A guardian records how they
 * say a letter, a syllable or a word, and wherever the app would say that,
 * the child hears them instead. A clip belongs to the sound, not to a
 * lesson: «π» recorded for «παπί» is the same «π» in «πίτα».
 *
 * Sentences are never recorded: the sentence under a picture changes with
 * the child's interest, and the device reads it.
 */
export const VOICE_KINDS = ['letter', 'syllable', 'word'] as const;
export type VoiceKind = (typeof VOICE_KINDS)[number];

export interface VoiceItem {
  kind: VoiceKind;
  /** As the lesson writes it. */
  text: string;
  /** Which clip this is. Two ways of writing the same sound have the same key. */
  key: string;
}

const SMALL_GREEK = /^[α-ωάέήίόύώϊϋΐΰ]+$/;
const LONGEST: Record<VoiceKind, number> = { letter: 1, syllable: 8, word: 24 };

/** A letter sounds the same with or without its accent, and both sigmas are one sound. */
function bare(letter: string): string {
  return letter.normalize('NFD').replace(/\p{M}/gu, '').replace('ς', 'σ');
}

/** Something a guardian can record, or null when it is not a letter, a syllable or a word of the lessons. */
export function voiceItem(kind: unknown, text: unknown): VoiceItem | null {
  if (typeof text !== 'string' || !(VOICE_KINDS as readonly unknown[]).includes(kind)) return null;
  const known = kind as VoiceKind;
  const written = text.normalize('NFC');
  if (!SMALL_GREEK.test(written) || [...written].length > LONGEST[known]) return null;
  return { kind: known, text: written, key: `${known}:${known === 'letter' ? bare(written) : written}` };
}

/** The key of the clip for something the app is about to say; null for what is never recorded, such as a sentence. */
export function voiceKey(said: { kind: string; text: string }): string | null {
  return voiceItem(said.kind, said.text)?.key ?? null;
}

function once(items: readonly (VoiceItem | null)[]): VoiceItem[] {
  const seen = new Set<string>();
  return items.flatMap((item) => {
    if (!item || seen.has(item.key)) return [];
    seen.add(item.key);
    return [item];
  });
}

/** What board G08 lists for a lesson: its letters, its syllables, then its word, each once. */
export function voiceToRecord(lesson: CurriculumLesson): VoiceItem[] {
  return once([...lesson.letters.flat().map((letter) => voiceItem('letter', letter)), ...lesson.syllables.map((syllable) => voiceItem('syllable', syllable)), voiceItem('word', lesson.word)]);
}

/** The kinds of sound file a browser's recorder makes. */
export const CLIP_TYPES = ['audio/mp4', 'audio/webm', 'audio/ogg'] as const;
export type ClipType = (typeof CLIP_TYPES)[number];

/** What a recorder calls its file, e.g. `audio/webm;codecs=opus`, as one of the kinds we keep. */
export function readClipType(raw: unknown): ClipType | null {
  const type = typeof raw === 'string' ? (raw.split(';')[0] ?? '').trim().toLowerCase() : '';
  return (CLIP_TYPES as readonly string[]).includes(type) ? (type as ClipType) : null;
}

/** A clip is a second or two of speech. This is far more than that needs, and little enough to keep hundreds. */
export const CLIP_MAX_BYTES = 256 * 1024;

/** No clip is longer than this. A guard against a phone left recording, not a limit anyone is told about. */
export const LONGEST_CLIP_MS = 10_000;

/** How many clips one family keeps. The whole of the first grade needs fewer. */
export const VOICE_CLIPS_AT_MOST = 400;

/** How each kind of file begins: at which byte, and with what. */
const BEGINS: Record<ClipType, { at: number; bytes: readonly number[] }> = {
  'audio/webm': { at: 0, bytes: [0x1a, 0x45, 0xdf, 0xa3] },
  'audio/ogg': { at: 0, bytes: [0x4f, 0x67, 0x67, 0x53] },
  // An MP4 file opens with a box called «ftyp», after the four bytes of that box's length.
  'audio/mp4': { at: 4, bytes: [0x66, 0x74, 0x79, 0x70] },
};

/** True when the file starts like the kind of sound file it says it is. What it says alone is not believed. */
export function clipLooksRight(type: ClipType, sound: Uint8Array): boolean {
  const { at, bytes } = BEGINS[type];
  return bytes.every((byte, index) => sound[at + index] === byte);
}

/** A clip as it is kept: what it is of, and which sound file it is. The sound itself is kept beside it, under its fingerprint. */
export interface VoiceClip extends VoiceItem {
  /** The SHA-256 of the sound file, in hex. A new recording is a new fingerprint. */
  clip: string;
  type: ClipType;
  size: number;
}

const FINGERPRINT = /^[0-9a-f]{64}$/;

export function readVoiceClip(raw: unknown): VoiceClip | null {
  if (!isRecord(raw)) return null;
  const item = voiceItem(raw.kind, raw.text);
  const type = readClipType(raw.type);
  const { clip, size } = raw;
  if (!item || !type || typeof clip !== 'string' || !FINGERPRINT.test(clip)) return null;
  if (typeof size !== 'number' || !Number.isInteger(size) || size < 1 || size > CLIP_MAX_BYTES) return null;
  return { ...item, clip, type, size };
}

/** A family's clips: one for each thing said (the last one given), in a fixed order, and no more than a family keeps. */
export function readVoice(raw: unknown): VoiceClip[] {
  const byKey = new Map<string, VoiceClip>();
  for (const one of Array.isArray(raw) ? raw : []) {
    const clip = readVoiceClip(one);
    if (clip) byKey.set(clip.key, clip);
  }
  return [...byKey.values()].sort((a, b) => (a.key < b.key ? -1 : 1)).slice(0, VOICE_CLIPS_AT_MOST);
}

/**
 * The family's clips that go with a lesson: for everything the lesson can
 * say. That is its syllables and its word, the cards that do not belong
 * (touching one says it), and every letter, because the keyboard has them all.
 */
export function lessonVoice(lesson: CurriculumLesson, voice: readonly VoiceClip[]): VoiceClip[] {
  const said = new Set([...lesson.syllables, lesson.extraSyllable].map((text) => `syllable:${text}`).concat([lesson.word, ...lesson.otherWords].map((text) => `word:${text}`)));
  return readVoice(voice.filter((clip) => clip.kind === 'letter' || said.has(clip.key)));
}
