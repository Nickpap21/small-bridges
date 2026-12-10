import { parseLessonRow, type CurriculumLesson, type LessonRow } from '../curriculum/lesson';
import { sanitizeLessonObject, type LessonObject } from '../curriculum/lesson-object';
import { isRecord } from '../curriculum/shapes';
import { sanitizeChildSettings, type ChildSettings } from '../family/child';
import { lessonVoice, readVoice, type VoiceClip } from '../family/voice';
import { isApproved, parseDraft, readApproval, type Approval, type Draft } from './draft';
import { contentHash } from './hash';

/**
 * Everything one lesson needs on the tablet, in one piece (ADR 0003): the
 * lesson as the curriculum has it, its object, the approved draft, and the
 * child's settings as they were when it was built, and which of the family's
 * voice clips it plays. A package is never edited; a change builds a new one
 * with a new id.
 *
 * The sound files are not inside this document: they are kept beside it,
 * each under the fingerprint the package names (ADR 0017). A device puts a
 * package in place only once it holds every one of them.
 */
export interface LessonPackage {
  schema: typeof PACKAGE_SCHEMA;
  /** Fingerprint of the content. Same content, same id. */
  id: string;
  /** The row of the curriculum table, as the teacher wrote it. */
  row: LessonRow;
  /** The row, parsed. Always derived from `row`, never stored on its own authority. */
  lesson: CurriculumLesson;
  /** The title of the school book, as printed on its cover: «Γλώσσα Α΄». Empty when it is not known. */
  book: string;
  object: LessonObject;
  draft: Draft;
  approval: Approval;
  child: ChildSettings;
  /** The family's clips for what this lesson says. Everything else is said by the device. */
  voice: VoiceClip[];
}

/** 2: a package names its voice clips. A package of schema 1 is read as one that has none. */
export const PACKAGE_SCHEMA = 2;

export interface PackageParts {
  row: LessonRow;
  book: string;
  object: LessonObject;
  draft: Draft;
  approval: Approval | null;
  child: ChildSettings;
  /** All the family's clips; the package keeps those this lesson says. */
  voice: readonly VoiceClip[];
}

export type PackageResult =
  | { ok: true; package: LessonPackage }
  | { ok: false; reason: 'bad-lesson' | 'wrong-object' | 'wrong-lesson' | 'not-approved' };

/** A book title is a few plain words. Anything else is dropped; the lesson works without it. */
function bookTitle(raw: unknown): string {
  const title = typeof raw === 'string' ? raw.normalize('NFC').trim() : '';
  return /^[\p{L}\p{N} .,΄'’–-]{1,40}$/u.test(title) ? title : '';
}

/**
 * The only way to make a package. It refuses a draft that is not approved
 * exactly as it stands, so nothing unapproved can be sent to a child.
 */
export function buildLessonPackage(parts: PackageParts): PackageResult {
  const parsed = parseLessonRow(parts.row, { objectIds: [parts.object.id] });
  if (!parsed.ok) {
    const onlyObject = parsed.problems.every((problem) => problem.column === 'object');
    return { ok: false, reason: onlyObject ? 'wrong-object' : 'bad-lesson' };
  }
  if (parts.draft.lessonId !== parsed.lesson.id) return { ok: false, reason: 'wrong-lesson' };
  if (parts.approval === null || !isApproved(parts.draft, parts.approval)) return { ok: false, reason: 'not-approved' };

  const content = {
    row: parts.row,
    book: bookTitle(parts.book),
    object: parts.object,
    draft: parts.draft,
    approval: parts.approval,
    child: parts.child,
    voice: lessonVoice(parsed.lesson, parts.voice),
  };
  return { ok: true, package: { schema: PACKAGE_SCHEMA, id: contentHash(content), ...content, lesson: parsed.lesson } };
}

/**
 * Reads a package from storage. Storage is not trusted either: every part is
 * validated again, the draft must still match its approval, and the id must
 * match the content. Anything else is not a package.
 */
export function readLessonPackage(raw: unknown): LessonPackage | null {
  if (!isRecord(raw) || typeof raw.id !== 'string') return null;
  if (raw.schema === 1) return readFirstSchema(raw);
  if (raw.schema !== PACKAGE_SCHEMA) return null;
  const parts = readParts(raw);
  const built = parts && buildLessonPackage({ ...parts, voice: readVoice(raw.voice) });
  return built?.ok && built.package.id === raw.id ? built.package : null;
}

/**
 * A package as the first version of the app stored it: the same content
 * without clips, and an id that covers exactly that. It is checked against
 * that id and comes back as a package of today with no clips.
 */
function readFirstSchema(raw: Record<string, unknown>): LessonPackage | null {
  const parts = readParts(raw);
  if (!parts || contentHash({ ...parts }) !== raw.id) return null;
  const built = buildLessonPackage({ ...parts, voice: [] });
  return built.ok ? built.package : null;
}

/** The parts every version of a package has, each through its own validator. */
function readParts(raw: Record<string, unknown>): Omit<PackageParts, 'voice' | 'approval'> & { approval: Approval } | null {

  const object = sanitizeLessonObject(raw.object);
  if (!object.ok) return null;
  const lesson = parseLessonRow(raw.row, { objectIds: [object.object.id] });
  if (!lesson.ok || !isRecord(raw.draft)) return null;

  const stored = raw.draft;
  const draft = parseDraft({ ...stored, lesson: stored.lessonId }, { lessonId: lesson.lesson.id, word: lesson.lesson.word, object: object.object });
  const child = sanitizeChildSettings(raw.child);
  const approval = readApproval(raw.approval);
  if (!draft.ok || !child || !approval) return null;

  const row = Object.fromEntries(Object.entries(raw.row as Record<string, unknown>).filter(([, value]) => typeof value === 'string')) as LessonRow;
  return { row, book: bookTitle(raw.book), object: object.object, draft: draft.draft, approval, child };
}
