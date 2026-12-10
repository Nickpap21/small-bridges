import { parseLessonRow, type CurriculumLesson, type LessonRow } from '../curriculum/lesson';
import { sanitizeLessonObject, type LessonObject } from '../curriculum/lesson-object';
import { isRecord } from '../curriculum/shapes';
import { sanitizeChildSettings, type ChildSettings } from '../family/child';
import { isApproved, parseDraft, type Approval, type Draft } from './draft';
import { contentHash } from './hash';

/**
 * Everything one lesson needs on the tablet, in one piece (ADR 0003): the
 * lesson as the curriculum has it, its object, the approved draft, and the
 * child's settings as they were when it was built. A package is never
 * edited; a change builds a new one with a new id.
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
}

export const PACKAGE_SCHEMA = 1;

export interface PackageParts {
  row: LessonRow;
  book: string;
  object: LessonObject;
  draft: Draft;
  approval: Approval | null;
  child: ChildSettings;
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

  const content = { row: parts.row, book: bookTitle(parts.book), object: parts.object, draft: parts.draft, approval: parts.approval, child: parts.child };
  return { ok: true, package: { schema: PACKAGE_SCHEMA, id: contentHash(content), ...content, lesson: parsed.lesson } };
}

/**
 * Reads a package from storage. Storage is not trusted either: every part is
 * validated again, the draft must still match its approval, and the id must
 * match the content. Anything else is not a package.
 */
export function readLessonPackage(raw: unknown): LessonPackage | null {
  if (!isRecord(raw) || raw.schema !== PACKAGE_SCHEMA || typeof raw.id !== 'string') return null;

  const object = sanitizeLessonObject(raw.object);
  if (!object.ok) return null;
  const lesson = parseLessonRow(raw.row, { objectIds: [object.object.id] });
  if (!lesson.ok || !isRecord(raw.draft) || !isRecord(raw.approval)) return null;

  const stored = raw.draft;
  const draft = parseDraft({ ...stored, lesson: stored.lessonId }, { lessonId: lesson.lesson.id, word: lesson.lesson.word, object: object.object });
  const child = sanitizeChildSettings(raw.child);
  const { draftHash, by, at } = raw.approval;
  if (!draft.ok || !child || typeof draftHash !== 'string' || (by !== 'guardian' && by !== 'editor') || typeof at !== 'string') return null;

  const row = Object.fromEntries(Object.entries(raw.row as Record<string, unknown>).filter(([, value]) => typeof value === 'string')) as LessonRow;
  const built = buildLessonPackage({ row, book: bookTitle(raw.book), object: object.object, draft: draft.draft, approval: { draftHash, by, at }, child });
  return built.ok && built.package.id === raw.id ? built.package : null;
}
