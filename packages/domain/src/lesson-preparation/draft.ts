import type { LessonObject } from '../curriculum/lesson-object';
import { isRecord } from '../curriculum/shapes';
import { contentHash } from './hash';
import { sanitizeScene, type Scene } from './scene';

/**
 * A draft is what changes with the child's interest: a picture, a sentence
 * and a caption for one lesson. It is written by a person or proposed by an
 * AI model, and either way it is untrusted until `parseDraft` has accepted
 * it, and invisible to the child until a guardian has approved it.
 *
 * A draft has no field of the lesson itself. It cannot say what the word is,
 * how it splits, or which other words are offered.
 */
export interface Draft {
  lessonId: string;
  /** What the picture is about, in the guardian's words. Never shown to the child. */
  interest: string;
  sentence: string;
  caption: { tag: string; text: string };
  /** What the picture shows, for screen readers. */
  description: string;
  scene: Scene;
}

export const DRAFT_LIMITS = { sentence: 80, caption: 80, tag: 16, description: 200, interest: 60 } as const;

export type DraftProblem = 'not-an-object' | 'wrong-lesson' | 'sentence' | 'caption' | 'description' | 'scene';
export type DraftResult = { ok: true; draft: Draft } | { ok: false; problem: DraftProblem };

export interface DraftCheck {
  lessonId: string;
  word: string;
  object: LessonObject;
}

/** Greek letters, digits, spaces and everyday punctuation. Nothing that could be markup. */
const PLAIN_GREEK = /^[Ͱ-Ͽἀ-῿0-9 .,;:!·«»()'’–-]+$/;

function plainText(raw: unknown, limit: number): string | null {
  if (typeof raw !== 'string') return null;
  const text = raw.normalize('NFC').trim();
  return text.length > 0 && text.length <= limit && PLAIN_GREEK.test(text) ? text : null;
}

/** The word must stand on its own, spelled exactly: «παπί», not «παπιά» or «παπίτσα». */
function containsWord(text: string, word: string): boolean {
  return text.split(/[^Ͱ-Ͽἀ-῿]+/).includes(word);
}

export function parseDraft(raw: unknown, check: DraftCheck): DraftResult {
  if (!isRecord(raw)) return { ok: false, problem: 'not-an-object' };
  const named = (key: string, expected: string) => raw[key] === undefined || raw[key] === expected;
  if (raw.lesson !== check.lessonId || !named('word', check.word) || !named('object', check.object.id)) return { ok: false, problem: 'wrong-lesson' };

  const sentence = plainText(raw.sentence, DRAFT_LIMITS.sentence);
  if (!sentence || !containsWord(sentence, check.word)) return { ok: false, problem: 'sentence' };

  const tag = isRecord(raw.caption) ? plainText(raw.caption.tag, DRAFT_LIMITS.tag) : null;
  const text = isRecord(raw.caption) ? plainText(raw.caption.text, DRAFT_LIMITS.caption) : null;
  if (!tag || !text) return { ok: false, problem: 'caption' };

  const description = plainText(raw.description, DRAFT_LIMITS.description);
  if (!description) return { ok: false, problem: 'description' };

  const scene = sanitizeScene(raw.scene, { targetWord: check.word, objectAspect: check.object.aspect });
  if (!scene.ok) return { ok: false, problem: 'scene' };

  const interest = typeof raw.interest === 'string' ? raw.interest.normalize('NFC').replace(/[^\p{L}\p{N} ,.'’-]/gu, '').trim().slice(0, DRAFT_LIMITS.interest) : '';

  return { ok: true, draft: { lessonId: check.lessonId, interest, sentence, caption: { tag, text }, description, scene: scene.scene } };
}

/**
 * A guardian's decision on one exact draft. `editor` is used for the pictures
 * that ship with the app, which a person on the team wrote and checked.
 */
export interface Approval {
  draftHash: string;
  by: 'guardian' | 'editor';
  /** When, as an ISO date-time. The caller supplies it; the domain has no clock. */
  at: string;
}

export function approveDraft(draft: Draft, by: Approval['by'], at: string): Approval {
  return { draftHash: contentHash(draft), by, at };
}

/** True only for the draft that was approved, unchanged. Any edit makes it false. */
export function isApproved(draft: Draft, approval: Approval | null): boolean {
  return approval !== null && approval.draftHash === contentHash(draft);
}
