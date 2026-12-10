import {
  approveDraft,
  buildLessonPackage,
  nameWithArticle,
  parseDraft,
  parseLessonRow,
  sanitizeChildSettings,
  sanitizeInterest,
  sanitizeLessonObject,
  type Approval,
  type ChildSettings,
  type CurriculumLesson,
  type Draft,
  type DraftCheck,
  type LessonObject,
  type LessonPackage,
  type VoiceClip,
  type LessonRow,
} from '@small-bridges/domain';
import book from '@small-bridges/content/books/glossa-a/book.json';
import rows from '@small-bridges/content/books/glossa-a/lessons.json';
import demo from '@small-bridges/content/demo.json';

/**
 * The content that ships inside the app: one book, its lessons, their objects
 * and the pictures a person on the team wrote and checked. It is read through
 * the same validators as anything that arrives from outside. A file that
 * fails stops the app at start-up instead of showing something unchecked; the
 * content tests make sure that never ships.
 *
 * A new lesson, object or picture is a new file in `content/`; nothing here
 * names one.
 *
 * Until there are accounts this is also where the one child, their saved
 * interests and the teacher's note come from.
 */
function fail(what: string, why: string): never {
  throw new Error(`Bundled content rejected: ${what} (${why})`);
}

const objectFiles = import.meta.glob<unknown>('../../../../content/objects/*.json', { eager: true, import: 'default' });
const draftFiles = import.meta.glob<unknown>('../../../../content/drafts/*.json', { eager: true, import: 'default' });

const objects = new Map<string, LessonObject>();
for (const raw of Object.values(objectFiles)) {
  const result = sanitizeLessonObject(raw);
  if (!result.ok) fail('lesson object', result.reason);
  objects.set(result.object.id, result.object);
}

/** A lesson of the book with what the pages need to show it. */
export interface BundledLesson {
  row: LessonRow;
  lesson: CurriculumLesson;
  object: LessonObject;
  bookTitle: string;
  unitTitle: string;
  /** «Το παπί». */
  objectName: string;
}

/** A picture for one lesson, written and checked by a person on the team. */
export interface BundledPicture {
  draft: Draft;
  /** The team's own check. A guardian still approves the picture for their child before the child sees it. */
  approval: Approval;
}

function loadLesson(row: LessonRow): BundledLesson {
  const parsed = parseLessonRow(row, { objectIds: [...objects.keys()] });
  if (!parsed.ok) fail(`lesson ${row.id}`, parsed.problems.map((problem) => `${problem.column}: ${problem.code}`).join(', '));
  const lesson = parsed.lesson;
  const units: Record<string, string> = book.units;
  return {
    row,
    lesson,
    object: objects.get(lesson.objectId) ?? fail(`lesson ${lesson.id}`, 'object'),
    bookTitle: book.title,
    unitTitle: units[String(lesson.unit)] ?? '',
    objectName: nameWithArticle(lesson),
  };
}

/** Every lesson of the book, in the book's order. */
export const lessons: readonly BundledLesson[] = rows.map(loadLesson).sort((a, b) => a.lesson.unit - b.lesson.unit || a.lesson.order - b.lesson.order);

export function findLesson(id: string | undefined): BundledLesson | undefined {
  return lessons.find((entry) => entry.lesson.id === id);
}

/** What a draft for this lesson is checked against. */
export function draftCheck({ lesson, object }: BundledLesson): DraftCheck {
  return { lessonId: lesson.id, word: lesson.word, object };
}

const pictures = new Map<string, BundledPicture[]>();
for (const [file, raw] of Object.entries(draftFiles)) {
  const { lesson: lessonId, reviewed } = raw as { lesson?: unknown; reviewed?: unknown };
  const lesson = findLesson(typeof lessonId === 'string' ? lessonId : undefined) ?? fail(file, 'lesson');
  const parsed = parseDraft(raw, draftCheck(lesson));
  if (!parsed.ok) fail(file, parsed.problem);
  if (typeof reviewed !== 'string') fail(file, 'reviewed');
  pictures.set(lesson.lesson.id, [...(pictures.get(lesson.lesson.id) ?? []), { draft: parsed.draft, approval: approveDraft(parsed.draft, 'editor', reviewed) }]);
}

/** The checked picture of this lesson about this interest, if the app ships one. */
export function pictureAbout(lessonId: string, interest: string): BundledPicture | undefined {
  return pictures.get(lessonId)?.find((picture) => picture.draft.interest === interest);
}

/** Every checked picture of this lesson. */
export function picturesOf(lessonId: string): readonly BundledPicture[] {
  return pictures.get(lessonId) ?? [];
}

export const defaultChild: ChildSettings = sanitizeChildSettings(demo.child) ?? fail('demo child', 'name');

export const demoNote = demo.note;

/** What the demo family has saved about what the child loves. Every lesson has a checked picture for each. */
export const savedInterests: readonly string[] = demo.interests.map((interest) => sanitizeInterest(interest) ?? fail('demo interests', 'empty'));

const firstLesson = findLesson(demoNote.lesson) ?? fail('demo note', 'lesson');
const firstPicture = pictureAbout(firstLesson.lesson.id, demoNote.interest) ?? fail('demo note', 'interest');

/**
 * The lesson a new device starts with, so that the app can be tried before
 * there is a family: the class lesson of the demo note with its picture, as
 * the team checked it.
 */
export const bundledLesson: BundledLesson & BundledPicture = { ...firstLesson, ...firstPicture };

/** A lesson sealed for one child. Null when the picture is not approved as it stands. */
export function buildPackage(lesson: BundledLesson, picture: { draft: Draft; approval: Approval | null }, child: ChildSettings, voice: readonly VoiceClip[] = []): LessonPackage | null {
  const built = buildLessonPackage({ row: lesson.row, book: lesson.bookTitle, object: lesson.object, draft: picture.draft, approval: picture.approval, child, voice });
  return built.ok ? built.package : null;
}

/** The starting lesson, sealed for this child, with the family's voice clips if it has any. */
export function buildBundledPackage(child: ChildSettings, voice: readonly VoiceClip[] = []): LessonPackage {
  return buildPackage(bundledLesson, bundledLesson, child, voice) ?? fail('lesson package', 'not approved');
}
