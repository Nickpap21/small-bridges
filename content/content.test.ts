import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  parseDraft,
  parseLessonRow,
  sanitizeChildSettings,
  sanitizeInterest,
  sanitizeLessonObject,
  type CurriculumLesson,
  type LessonObject,
} from '@small-bridges/domain';

const here = import.meta.dirname;
const json = (...path: string[]) => JSON.parse(readFileSync(join(here, ...path), 'utf8')) as unknown;
const read = (folder: string) =>
  readdirSync(join(here, folder))
    .filter((name) => name.endsWith('.json'))
    .map((name) => ({ name, data: json(folder, name) as Record<string, unknown> }));

const objects = new Map<string, LessonObject>();
const lessons = new Map<string, CurriculumLesson>();
/** «papi · το δελτίο καιρού»: which lesson has a picture about what. */
const pictures = new Set<string>();

describe('lesson objects', () => {
  for (const { name, data } of read('objects')) {
    it(`${name} is a valid catalogue entry, stored exactly as it is drawn`, () => {
      const result = sanitizeLessonObject(data);
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(`${result.object.id}.json`).toBe(name);
      expect(result.object.shapes).toEqual(data.shapes);
      expect(result.object.description).toBe(data.description);
      objects.set(result.object.id, result.object);
    });
  }
});

describe('books', () => {
  for (const edition of readdirSync(join(here, 'books'))) {
    const book = json('books', edition, 'book.json') as { id: string; units: Record<string, string> };
    const rows = json('books', edition, 'lessons.json') as Record<string, string>[];

    it(`${edition} is named after its folder`, () => {
      expect(book.id).toBe(edition);
    });

    for (const row of rows) {
      it(`${edition}: the row "${row.id}" is a lesson with an object from the catalogue and a unit of the book`, () => {
        const result = parseLessonRow(row, { objectIds: [...objects.keys()] });
        expect(result.ok ? [] : result.problems).toEqual([]);
        if (!result.ok) return;
        expect(book.units[String(result.lesson.unit)]).toBeTruthy();
        expect(lessons.has(result.lesson.id), 'lesson ids are not repeated').toBe(false);
        lessons.set(result.lesson.id, result.lesson);
      });
    }
  }
});

describe('drafts', () => {
  for (const { name, data } of read('drafts')) {
    it(`${name} is accepted for its lesson exactly as written, and says when a person checked it`, () => {
      const lesson = lessons.get(String(data.lesson));
      expect(lesson, `lesson "${String(data.lesson)}" is in a book`).toBeDefined();
      const object = lesson && objects.get(lesson.objectId);
      if (!lesson || !object) return;

      const result = parseDraft(data, { lessonId: lesson.id, word: lesson.word, object });
      expect(result.ok ? null : result.problem).toBeNull();
      if (!result.ok) return;
      const { lessonId, ...written } = result.draft;
      expect(lessonId).toBe(data.lesson);
      expect(data).toMatchObject(written);
      expect(String(data.reviewed)).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);

      const key = `${lessonId} · ${result.draft.interest}`;
      expect(result.draft.interest, 'a picture says what it is about').not.toBe('');
      expect(pictures.has(key), 'one picture per lesson and interest').toBe(false);
      pictures.add(key);
    });
  }
});

describe('the demo family', () => {
  const demo = json('demo.json') as { child: unknown; interests: unknown[]; note: { lesson: string; interest: string } };

  it('has a child with settings the app accepts unchanged, and a note about a lesson that exists', () => {
    expect(sanitizeChildSettings(demo.child)).toEqual(demo.child);
    expect(lessons.has(demo.note.lesson)).toBe(true);
  });

  it('has saved interests, written the way the app keeps them, and the note names one of them', () => {
    expect(demo.interests.length).toBeGreaterThan(0);
    expect(demo.interests.map(sanitizeInterest)).toEqual(demo.interests);
    expect(new Set(demo.interests).size).toBe(demo.interests.length);
    expect(demo.interests).toContain(demo.note.interest);
  });

  it('has a checked picture for every lesson and every saved interest, so choosing one never leads nowhere', () => {
    const missing = [...lessons.keys()].flatMap((lesson) => demo.interests.map((interest) => `${lesson} · ${String(interest)}`)).filter((key) => !pictures.has(key));
    expect(missing).toEqual([]);
  });
});
