import { describe, expect, it } from 'vitest';
import type { LessonRow } from '../curriculum/lesson';
import { sanitizeLessonObject } from '../curriculum/lesson-object';
import type { ChildSettings } from '../family/child';
import { readVoice } from '../family/voice';
import { approveDraft, isApproved, parseDraft } from './draft';
import { contentHash } from './hash';
import { buildLessonPackage, readLessonPackage } from './package';

const row: LessonRow = {
  id: 'papi',
  unit: '1',
  order: '1',
  word: 'παπί',
  article: 'το',
  genitive: 'του παπιού',
  syllables: 'πα-πί',
  goal: 'Διαβάζω «πα» και «πί». Τα ενώνω και γράφω «παπί».',
  new_letters: 'π α ι',
  other_words: 'πίτα, πανί',
  extra_syllable: 'τα',
  extra_letters: 'τ ν',
  read_together: 'Πα πα πα / Πι πι πι',
  pages: '10-11',
  object: 'duck',
};

const duckResult = sanitizeLessonObject({
  id: 'duck',
  viewBox: [0, 0, 120, 100],
  description: 'a duck',
  shapes: [{ t: 'circle', cx: 60, cy: 50, r: 40, fill: 'yellow' }],
});
if (!duckResult.ok) throw new Error('test object is invalid');
const duck = duckResult.object;

const rawDraft = {
  lesson: 'papi',
  interest: 'weather',
  word: 'παπί',
  object: 'duck',
  sentence: 'Το παπί κρατά μια ομπρέλα.',
  caption: { tag: 'ΚΑΙΡΟΣ', text: 'Σήμερα στη λίμνη: βροχή και ένα παπί!' },
  description: 'Βρέχει στη λίμνη. Το παπί κρατά μια κόκκινη ομπρέλα.',
  scene: {
    background: 'sky',
    objects: [{ word: 'σύννεφο', shapes: [{ t: 'circle', cx: 500, cy: 100, r: 60, fill: 'paper' }] }],
    lessonObject: { x: 300, y: 260, w: 220 },
  },
};

const child: ChildSettings = {
  name: { article: 'ο', nominative: 'Γιάννης', vocative: 'Γιάννη', genitive: 'Γιάννη' },
  token: 'triangle',
  writingMode: 'trace',
  stageOrder: ['see', 'listen', 'solve', 'write', 'make', 'read', 'play', 'show'],
  sound: 'normal',
  motion: 'calm',
};

function draftFrom(change: Record<string, unknown> = {}) {
  const result = parseDraft({ ...rawDraft, ...change }, { lessonId: 'papi', word: 'παπί', object: duck });
  if (!result.ok) throw new Error(`test draft is invalid: ${result.problem}`);
  return result.draft;
}

describe('a draft', () => {
  const check = { lessonId: 'papi', word: 'παπί', object: duck };
  const problem = (change: Record<string, unknown>) => {
    const result = parseDraft({ ...rawDraft, ...change }, check);
    return result.ok ? null : result.problem;
  };

  it('is accepted when it is for this lesson and keeps the word in its sentence', () => {
    const draft = draftFrom();
    expect(draft.sentence).toBe('Το παπί κρατά μια ομπρέλα.');
    expect(draft.scene.objects).toHaveLength(1);
  });

  it('holds a picture and a story, and no field of the lesson', () => {
    const draft = draftFrom({ syllables: 'πα-πά', goal: 'κάτι άλλο', otherWords: ['x'] });
    expect(Object.keys(draft).sort()).toEqual(['caption', 'description', 'interest', 'lessonId', 'scene', 'sentence']);
  });

  it('is refused when it is for another lesson or another object', () => {
    expect(problem({ lesson: 'pita' })).toBe('wrong-lesson');
    expect(problem({ word: 'πίτα' })).toBe('wrong-lesson');
    expect(problem({ object: 'pie' })).toBe('wrong-lesson');
  });

  it('is refused when the sentence drops, changes or decorates the word', () => {
    expect(problem({ sentence: 'Η πάπια κρατά μια ομπρέλα.' })).toBe('sentence');
    expect(problem({ sentence: 'Τα παπιά κρατούν ομπρέλες.' })).toBe('sentence');
    expect(problem({ sentence: 'Το <b>παπί</b> κρατά μια ομπρέλα.' })).toBe('sentence');
    expect(problem({ sentence: `Το παπί ${'πάει '.repeat(30)}.` })).toBe('sentence');
    expect(problem({ sentence: '' })).toBe('sentence');
  });

  it('is refused when the caption is not plain Greek text', () => {
    expect(problem({ caption: { tag: 'ΚΑΙΡΟΣ', text: '<script>alert(1)</script>' } })).toBe('caption');
    expect(problem({ caption: 'Σήμερα' })).toBe('caption');
  });

  it('is refused when the scene has nothing safe to draw, or when it is junk', () => {
    expect(problem({ scene: { objects: [{ shapes: [{ t: 'script', src: 'x' }] }] } })).toBe('scene');
    expect(parseDraft('το παπί', check).ok).toBe(false);
  });

  it('never carries its own drawing of the lesson object', () => {
    const draft = draftFrom({
      scene: {
        ...rawDraft.scene,
        objects: [...rawDraft.scene.objects, { word: 'παπί', shapes: [{ t: 'circle', cx: 100, cy: 100, r: 50, fill: 'terracotta' }] }],
      },
    });
    expect(draft.scene.objects.map((o) => o.word)).toEqual(['σύννεφο']);
  });
});

describe('approval', () => {
  it('covers one exact draft', () => {
    const draft = draftFrom();
    const approval = approveDraft(draft, 'guardian', '2026-12-10T08:00:00Z');
    expect(isApproved(draft, approval)).toBe(true);
    expect(approval).toEqual({ draftHash: contentHash(draft), by: 'guardian', at: '2026-12-10T08:00:00Z' });
  });

  it('is cleared by any edit: sentence, caption or picture', () => {
    const approval = approveDraft(draftFrom(), 'guardian', '2026-12-10T08:00:00Z');
    expect(isApproved(draftFrom({ sentence: 'Το παπί κρατά μια μεγάλη ομπρέλα.' }), approval)).toBe(false);
    expect(isApproved(draftFrom({ caption: { tag: 'ΚΑΙΡΟΣ', text: 'Βροχή και ένα παπί!' } }), approval)).toBe(false);
    expect(isApproved(draftFrom({ scene: { ...rawDraft.scene, background: 'mist' } }), approval)).toBe(false);
  });

  it('does not depend on the order in which fields were written', () => {
    expect(contentHash({ a: 1, b: [1, 2], c: { x: 'χ', y: null } })).toBe(contentHash({ c: { y: null, x: 'χ' }, b: [1, 2], a: 1 }));
    expect(contentHash({ a: 1 })).not.toBe(contentHash({ a: 2 }));
    expect(contentHash([1, 2])).not.toBe(contentHash([2, 1]));
  });
});

describe('a lesson package', () => {
  const draft = draftFrom();
  const approval = approveDraft(draft, 'guardian', '2026-12-10T08:00:00Z');
  const voice = readVoice([
    { kind: 'letter', text: 'π', clip: 'a'.repeat(64), type: 'audio/webm', size: 2100 },
    { kind: 'word', text: 'παπί', clip: 'b'.repeat(64), type: 'audio/mp4', size: 9000 },
    { kind: 'word', text: 'μαμά', clip: 'c'.repeat(64), type: 'audio/mp4', size: 9000 },
  ]);
  const parts = { row, book: 'Γλώσσα Α΄', object: duck, draft, approval, child, voice: [] };

  it('carries the title of the school book, and drops a title that is not plain words', () => {
    const titled = buildLessonPackage(parts);
    expect(titled.ok && titled.package.book).toBe('Γλώσσα Α΄');
    const odd = buildLessonPackage({ ...parts, book: '<img src=x>' });
    expect(odd.ok && odd.package.book).toBe('');
  });

  it('is built from a lesson, its object, an approved draft and the child’s settings', () => {
    const result = buildLessonPackage(parts);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.package.schema).toBe(2);
    expect(result.package.lesson.word).toBe('παπί');
    expect(result.package.lesson.syllables).toEqual(['πα', 'πί']);
    expect(result.package.draft).toEqual(draft);
    expect(result.package.child).toEqual(child);
  });

  it('cannot be built without approval', () => {
    const unapproved = buildLessonPackage({ ...parts, approval: null });
    expect(unapproved).toEqual({ ok: false, reason: 'not-approved' });
  });

  it('cannot be built from a draft that was edited after it was approved', () => {
    const edited = draftFrom({ sentence: 'Το παπί κρατά μια τεράστια ομπρέλα.' });
    expect(buildLessonPackage({ ...parts, draft: edited })).toEqual({ ok: false, reason: 'not-approved' });
  });

  it('cannot be built from a draft for another lesson, a wrong object, or a bad lesson row', () => {
    expect(buildLessonPackage({ ...parts, draft: { ...draft, lessonId: 'pita' }, approval: approveDraft({ ...draft, lessonId: 'pita' }, 'guardian', 'x') })).toEqual({
      ok: false,
      reason: 'wrong-lesson',
    });
    expect(buildLessonPackage({ ...parts, object: { ...duck, id: 'pie' } })).toEqual({ ok: false, reason: 'wrong-object' });
    expect(buildLessonPackage({ ...parts, row: { ...row, syllables: 'πα-πα' } })).toEqual({ ok: false, reason: 'bad-lesson' });
  });

  it('takes its lesson from the curriculum only: the same lesson whatever the interest', () => {
    const other = draftFrom({ interest: 'trains', sentence: 'Το παπί βλέπει ένα τρένο.', caption: { tag: 'ΤΡΕΝΑ', text: 'Ένα παπί στον σταθμό!' } });
    const a = buildLessonPackage(parts);
    const b = buildLessonPackage({ ...parts, draft: other, approval: approveDraft(other, 'guardian', 'x') });
    expect(a.ok && b.ok && a.package.lesson).toEqual(b.ok && b.package.lesson);
    expect(a.ok && b.ok && a.package.id !== b.package.id).toBe(true);
  });

  it('gets the same id for the same content, and a new id when anything changes', () => {
    const a = buildLessonPackage(parts);
    const b = buildLessonPackage({ ...parts });
    const c = buildLessonPackage({ ...parts, child: { ...child, writingMode: 'cards' } });
    expect(a.ok && b.ok && c.ok).toBe(true);
    if (!a.ok || !b.ok || !c.ok) return;
    expect(a.package.id).toBe(b.package.id);
    expect(c.package.id).not.toBe(a.package.id);
  });

  it('names the family’s clips for what this lesson says, and no other clip', () => {
    const built = buildLessonPackage({ ...parts, voice });
    expect(built.ok && built.package.voice.map(({ key }) => key)).toEqual(['letter:π', 'word:παπί']);
  });

  it('is a new package when a clip is recorded again', () => {
    const before = buildLessonPackage({ ...parts, voice });
    const again = buildLessonPackage({ ...parts, voice: voice.map((clip) => (clip.key === 'letter:π' ? { ...clip, clip: 'd'.repeat(64) } : clip)) });
    const elsewhere = buildLessonPackage({ ...parts, voice: voice.map((clip) => (clip.key === 'word:μαμά' ? { ...clip, clip: 'd'.repeat(64) } : clip)) });
    expect(before.ok && again.ok && elsewhere.ok).toBe(true);
    if (!before.ok || !again.ok || !elsewhere.ok) return;
    expect(again.package.id).not.toBe(before.package.id);
    // A clip the lesson never says is not part of it.
    expect(elsewhere.package.id).toBe(before.package.id);
  });

  it('survives being stored and read back', () => {
    const built = buildLessonPackage({ ...parts, voice });
    if (!built.ok) throw new Error('not built');
    const stored: unknown = JSON.parse(JSON.stringify(built.package));
    expect(readLessonPackage(stored)).toEqual(built.package);
  });

  function buildLessonPackageWith(clips: typeof voice) {
    const built = buildLessonPackage({ ...parts, voice: clips });
    if (!built.ok) throw new Error('not built');
    return built.package;
  }

  it('still opens a package stored before clips existed, as the same lesson with no clips', () => {
    const content = { row, book: 'Γλώσσα Α΄', object: duck, draft, approval, child };
    const old: unknown = JSON.parse(JSON.stringify({ schema: 1, id: contentHash(content), ...content, lesson: { id: 'papi' } }));
    const read = readLessonPackage(old);
    expect(read).toEqual(buildLessonPackageWith([]));
    expect(read?.schema).toBe(2);
    // An old package that was changed is still refused.
    expect(readLessonPackage({ ...(old as Record<string, unknown>), book: 'Άλλο' })).toBeNull();
  });

  it('is refused on reading if anything in it was changed, or if it is not a package at all', () => {
    const built = buildLessonPackage(parts);
    if (!built.ok) throw new Error('not built');
    const copy = () => JSON.parse(JSON.stringify(built.package)) as Record<string, Record<string, unknown>>;

    const sentence = copy();
    (sentence.draft as Record<string, unknown>).sentence = 'Το παπί κάνει κάτι άλλο.';
    expect(readLessonPackage(sentence)).toBeNull();

    const lesson = copy();
    (lesson.row as Record<string, unknown>).other_words = 'πίτα, τόπι';
    expect(readLessonPackage(lesson)).toBeNull();

    const settings = copy();
    (settings.child as Record<string, unknown>).writingMode = 'cards';
    expect(readLessonPackage(settings)).toBeNull();

    const clips = JSON.parse(JSON.stringify(buildLessonPackageWith(voice))) as { voice: Record<string, unknown>[] };
    (clips.voice[0] as Record<string, unknown>).clip = 'e'.repeat(64);
    expect(readLessonPackage(clips)).toBeNull();

    expect(readLessonPackage({ ...copy(), schema: 3 })).toBeNull();
    expect(readLessonPackage(null)).toBeNull();
    expect(readLessonPackage('package')).toBeNull();
    expect(readLessonPackage({})).toBeNull();
  });
});
