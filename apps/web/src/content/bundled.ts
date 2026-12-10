import {
  approveDraft,
  buildLessonPackage,
  nameWithArticle,
  parseDraft,
  parseLessonRow,
  sanitizeChildSettings,
  sanitizeLessonObject,
  type Approval,
  type ChildSettings,
  type CurriculumLesson,
  type Draft,
  type LessonObject,
  type LessonPackage,
  type LessonRow,
} from '@small-bridges/domain';
import book from '@small-bridges/content/books/glossa-a/book.json';
import rows from '@small-bridges/content/books/glossa-a/lessons.json';
import demo from '@small-bridges/content/demo.json';
import papiWeather from '@small-bridges/content/drafts/papi-weather.json';
import duck from '@small-bridges/content/objects/duck.json';

/**
 * The content that ships inside the app: one book, its lessons, their objects
 * and the pictures a person on the team wrote and checked. It is read through
 * the same validators as anything that arrives from outside. A file that
 * fails stops the app at start-up instead of showing something unchecked; the
 * content tests make sure that never ships.
 *
 * Until there are accounts (Milestone 2) this is also where the one child and
 * the teacher's note come from.
 */
function fail(what: string, why: string): never {
  throw new Error(`Bundled content rejected: ${what} (${why})`);
}

function loadObject(raw: unknown): LessonObject {
  const result = sanitizeLessonObject(raw);
  return result.ok ? result.object : fail('lesson object', result.reason);
}

const objects: Record<string, LessonObject> = { duck: loadObject(duck) };

export interface BundledLesson {
  row: LessonRow;
  lesson: CurriculumLesson;
  object: LessonObject;
  draft: Draft;
  /** The team's own check of the draft; a family's lessons are approved by the guardian instead. */
  approval: Approval;
  bookTitle: string;
  unitTitle: string;
  /** «Το παπί». */
  objectName: string;
}

function loadLesson(row: LessonRow, rawDraft: { reviewed: string }): BundledLesson {
  const parsed = parseLessonRow(row, { objectIds: Object.keys(objects) });
  if (!parsed.ok) fail(`lesson ${row.id}`, parsed.problems.map((problem) => `${problem.column}: ${problem.code}`).join(', '));
  const lesson = parsed.lesson;
  const object = objects[lesson.objectId] ?? fail(`lesson ${lesson.id}`, 'object');
  const draft = parseDraft(rawDraft, { lessonId: lesson.id, word: lesson.word, object });
  if (!draft.ok) fail(`draft for ${lesson.id}`, draft.problem);
  const units: Record<string, string> = book.units;
  return {
    row,
    lesson,
    object,
    draft: draft.draft,
    approval: approveDraft(draft.draft, 'editor', rawDraft.reviewed),
    bookTitle: book.title,
    unitTitle: units[String(lesson.unit)] ?? '',
    objectName: nameWithArticle(lesson),
  };
}

const [papiRow] = rows;
if (!papiRow) fail('book', 'no lessons');

/** The one lesson of this milestone. */
export const bundledLesson = loadLesson(papiRow, papiWeather);

export const defaultChild: ChildSettings = sanitizeChildSettings(demo.child) ?? fail('demo child', 'name');

export const demoNote = demo.note;

/** What "send to the tablet" will produce once there is a parent to send it: the lesson, sealed for one child. */
export function buildBundledPackage(child: ChildSettings): LessonPackage {
  const { row, object, draft, approval } = bundledLesson;
  const built = buildLessonPackage({ row, book: bundledLesson.bookTitle, object, draft, approval, child });
  return built.ok ? built.package : fail('lesson package', built.reason);
}
