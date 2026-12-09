import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { sanitizeLessonObject, sanitizeScene, type LessonObject } from '@small-bridges/domain';

const here = import.meta.dirname;
const read = (folder: string) =>
  readdirSync(join(here, folder))
    .filter((name) => name.endsWith('.json'))
    .map((name) => ({ name, data: JSON.parse(readFileSync(join(here, folder, name), 'utf8')) as Record<string, unknown> }));

const objects = new Map<string, LessonObject>();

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

describe('drafts', () => {
  for (const { name, data } of read('drafts')) {
    it(`${name} uses a catalogue object and a scene the validator leaves unchanged`, () => {
      const object = objects.get(String(data.object));
      expect(object, `object "${String(data.object)}" is in the catalogue`).toBeDefined();
      if (!object) return;
      const result = sanitizeScene(data.scene, { targetWord: String(data.word), objectAspect: object.aspect });
      expect(result.ok).toBe(true);
      if (result.ok) expect(result.scene).toEqual(data.scene);
    });

    it(`${name} keeps the lesson word, spelled exactly, in the sentence and the caption`, () => {
      const word = String(data.word);
      expect(String(data.sentence)).toContain(word);
      expect(String((data.caption as { text: string }).text)).toContain(word);
    });
  }
});
