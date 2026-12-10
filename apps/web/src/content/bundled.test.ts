import { describe, expect, it } from 'vitest';
import { isApproved } from '@small-bridges/domain';
import { buildPackage, bundledLesson, defaultChild, findLesson, lessons, pictureAbout, picturesOf, savedInterests } from './bundled';

describe('the content that ships with the app', () => {
  it('holds the lessons of the book in the book’s order', () => {
    expect(lessons.map((entry) => entry.lesson.word)).toEqual(['παπί', 'πίτα', 'πατάτα']);
    expect(lessons.map((entry) => entry.object.id)).toEqual(['duck', 'pie', 'potato']);
    expect(findLesson('pita')?.objectName).toBe('Η πίτα');
    expect(findLesson('nothing')).toBeUndefined();
    expect(findLesson(undefined)).toBeUndefined();
  });

  it('has a checked picture of every lesson for every saved interest', () => {
    for (const { lesson } of lessons) {
      for (const interest of savedInterests) {
        const picture = pictureAbout(lesson.id, interest);
        expect(picture?.draft.lessonId, `${lesson.id} · ${interest}`).toBe(lesson.id);
        expect(picture && isApproved(picture.draft, picture.approval)).toBe(true);
        expect(picture?.approval.by).toBe('editor');
      }
      expect(picturesOf(lesson.id)).toHaveLength(savedInterests.length);
    }
    expect(pictureAbout('papi', 'οι δεινόσαυροι')).toBeUndefined();
    expect(picturesOf('nothing')).toEqual([]);
  });

  it('starts a new device with the class lesson and the picture the demo family uses', () => {
    expect(bundledLesson.lesson.id).toBe('papi');
    expect(bundledLesson.draft.interest).toBe('το δελτίο καιρού');
  });

  it('seals any lesson with any of its pictures, and none with a picture nobody approved', () => {
    for (const entry of lessons) {
      for (const picture of picturesOf(entry.lesson.id)) {
        const sealed = buildPackage(entry, picture, defaultChild);
        expect(sealed?.lesson.word).toBe(entry.lesson.word);
        expect(sealed?.draft).toEqual(picture.draft);
      }
    }
    const [papi, pita] = lessons;
    const picture = picturesOf('papi')[0];
    if (!papi || !pita || !picture) throw new Error('content is missing');
    expect(buildPackage(papi, { draft: picture.draft, approval: null }, defaultChild)).toBeNull();
    expect(buildPackage(papi, { draft: { ...picture.draft, sentence: 'Το παπί τρέχει.' }, approval: picture.approval }, defaultChild)).toBeNull();
    expect(buildPackage(pita, picture, defaultChild)).toBeNull();
  });
});
