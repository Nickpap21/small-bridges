import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseLessonRow, sanitizeLessonObject, type CurriculumLesson, type DraftCheck, type LessonObject, type LessonRow } from '@small-bridges/domain';

/** A lesson as the server knows it: what a package is sealed from. */
export interface LibraryLesson {
  row: LessonRow;
  lesson: CurriculumLesson;
  object: LessonObject;
  bookTitle: string;
}

export interface Library {
  find(lessonId: string): LibraryLesson | undefined;
}

export function draftCheck({ lesson, object }: LibraryLesson): DraftCheck {
  return { lessonId: lesson.id, word: lesson.word, object };
}

const read = (file: string): unknown => JSON.parse(readFileSync(file, 'utf8'));

/**
 * The curriculum the server ships with, read from the same `content/` files
 * as the app and through the same validators. A file that fails stops the
 * server at start-up instead of letting it seal something unchecked.
 */
export function loadLibrary(dir: string): Library {
  const objects = new Map<string, LessonObject>();
  for (const file of readdirSync(join(dir, 'objects')).filter((name) => name.endsWith('.json'))) {
    const result = sanitizeLessonObject(read(join(dir, 'objects', file)));
    if (!result.ok) throw new Error(`content rejected: object ${file} (${result.reason})`);
    objects.set(result.object.id, result.object);
  }

  const lessons = new Map<string, LibraryLesson>();
  for (const book of readdirSync(join(dir, 'books'))) {
    const { title } = read(join(dir, 'books', book, 'book.json')) as { title?: unknown };
    const rows = read(join(dir, 'books', book, 'lessons.json'));
    if (typeof title !== 'string' || !Array.isArray(rows)) throw new Error(`content rejected: book ${book}`);
    for (const row of rows as LessonRow[]) {
      const parsed = parseLessonRow(row, { objectIds: [...objects.keys()] });
      const object = parsed.ok ? objects.get(parsed.lesson.objectId) : undefined;
      if (!parsed.ok || !object) throw new Error(`content rejected: a lesson of ${book}`);
      lessons.set(parsed.lesson.id, { row, lesson: parsed.lesson, object, bookTitle: title });
    }
  }
  return { find: (lessonId) => lessons.get(lessonId) };
}
