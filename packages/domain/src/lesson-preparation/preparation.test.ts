import { describe, expect, it } from 'vitest';
import { sanitizeLessonObject } from '../curriculum/lesson-object';
import { approveDraft, isApproved, parseDraft, sentenceProblem, type Draft } from './draft';
import { approvePreparation, isReady, prepare, readPreparation, reword, stepOpen, PREPARATION_STEPS } from './preparation';

const duckResult = sanitizeLessonObject({
  id: 'duck',
  viewBox: [0, 0, 120, 100],
  description: 'a duck',
  shapes: [{ t: 'circle', cx: 60, cy: 50, r: 40, fill: 'yellow' }],
});
if (!duckResult.ok) throw new Error('test object is invalid');
const check = { lessonId: 'papi', word: 'παπί', object: duckResult.object };

const parsed = parseDraft(
  {
    lesson: 'papi',
    interest: 'τα τρένα',
    sentence: 'Το παπί ταξιδεύει με το τρένο.',
    caption: { tag: 'ΣΤΑΘΜΟΣ', text: 'Το τρένο φεύγει. Μέσα είναι ένα παπί!' },
    description: 'Ένα τρένο. Το παπί κάθεται στο βαγόνι.',
    scene: {
      background: 'sky',
      objects: [{ word: 'τρένο', shapes: [{ t: 'rect', x: 40, y: 236, w: 150, h: 136, rx: 14, fill: 'terracotta' }] }],
      lessonObject: { x: 300, y: 260, w: 220 },
    },
  },
  check,
);
if (!parsed.ok) throw new Error('test draft is invalid');
const draft: Draft = parsed.draft;
const NOW = '2026-12-10T09:00:00Z';

describe('preparing a lesson', () => {
  it('starts with a picture nobody has approved', () => {
    const preparation = prepare(draft);
    expect(preparation).toEqual({ lessonId: 'papi', draft, approval: null });
    expect(isReady(preparation)).toBe(false);
  });

  it('is ready once the guardian has approved the picture as it stands', () => {
    const approved = approvePreparation(prepare(draft), NOW);
    expect(approved.approval).toEqual({ draftHash: approveDraft(draft, 'guardian', NOW).draftHash, by: 'guardian', at: NOW });
    expect(isReady(approved)).toBe(true);
    expect(isApproved(approved.draft, approved.approval)).toBe(true);
  });

  it('does not change the preparation it was given', () => {
    const first = prepare(draft);
    approvePreparation(first, NOW);
    expect(first.approval).toBeNull();
  });
});

describe('the guardian’s own words', () => {
  it('replace the sentence under the picture', () => {
    const result = reword(prepare(draft), { sentence: 'Το παπί πάει ταξίδι.' }, check);
    expect(result.ok && result.preparation.draft.sentence).toBe('Το παπί πάει ταξίδι.');
    expect(result.ok && result.preparation.draft.caption).toEqual(draft.caption);
    expect(result.ok && result.preparation.draft.scene).toEqual(draft.scene);
  });

  it('replace what the caption says, never its tag', () => {
    const result = reword(prepare(draft), { caption: 'Ένα παπί στο τρένο!' }, check);
    expect(result.ok && result.preparation.draft.caption).toEqual({ tag: 'ΣΤΑΘΜΟΣ', text: 'Ένα παπί στο τρένο!' });
  });

  it('withdraw an approval that was given to other words', () => {
    const approved = approvePreparation(prepare(draft), NOW);
    const result = reword(approved, { sentence: 'Το παπί πάει ταξίδι.' }, check);
    expect(result.ok && result.preparation.approval).toBeNull();
    expect(result.ok && isReady(result.preparation)).toBe(false);
  });

  it('keep the approval when nothing was changed', () => {
    const approved = approvePreparation(prepare(draft), NOW);
    const result = reword(approved, { sentence: `  ${draft.sentence} `, caption: draft.caption.text }, check);
    expect(result.ok && result.preparation).toEqual(approved);
  });

  it('are refused when the sentence loses the lesson’s word', () => {
    expect(reword(prepare(draft), { sentence: 'Το τρένο φεύγει.' }, check)).toEqual({ ok: false, problem: 'sentence' });
    expect(reword(prepare(draft), { sentence: 'Τα παπιά ταξιδεύουν.' }, check)).toEqual({ ok: false, problem: 'sentence' });
  });

  it('are refused when they are not plain Greek', () => {
    expect(reword(prepare(draft), { sentence: 'Το παπί <b>τρέχει</b>.' }, check)).toEqual({ ok: false, problem: 'sentence' });
    expect(reword(prepare(draft), { caption: 'The duck!' }, check)).toEqual({ ok: false, problem: 'caption' });
    expect(reword(prepare(draft), { caption: '' }, check)).toEqual({ ok: false, problem: 'caption' });
  });
});

describe('what is wrong with a sentence, for the guardian who is typing it', () => {
  it('is nothing when the word stands in it', () => {
    expect(sentenceProblem('Το παπί κρατά μια ομπρέλα.', 'παπί')).toBeNull();
  });

  it('says so when it is empty, too long, or holds something that is not Greek text', () => {
    expect(sentenceProblem('   ', 'παπί')).toBe('empty');
    expect(sentenceProblem(`Το παπί ${'α'.repeat(80)}`, 'παπί')).toBe('too-long');
    expect(sentenceProblem('Το παπί says quack.', 'παπί')).toBe('not-plain');
    expect(sentenceProblem(7, 'παπί')).toBe('empty');
  });

  it('says so when the word is missing or changed', () => {
    expect(sentenceProblem('Η πάπια κολυμπά.', 'παπί')).toBe('word-missing');
    expect(sentenceProblem('Τα παπιά κολυμπούν.', 'παπί')).toBe('word-missing');
  });
});

describe('a preparation read back from storage', () => {
  const stored = (preparation: unknown) => JSON.parse(JSON.stringify(preparation)) as unknown;

  it('is the same preparation', () => {
    const approved = approvePreparation(prepare(draft), NOW);
    expect(readPreparation(stored(approved), check)).toEqual(approved);
    expect(readPreparation(stored(prepare(draft)), check)).toEqual(prepare(draft));
  });

  it('keeps the team’s own check of a picture that ships with the app', () => {
    const shipped = { lessonId: 'papi', draft, approval: approveDraft(draft, 'editor', NOW) };
    expect(readPreparation(stored(shipped), check)).toEqual(shipped);
  });

  it('is not approved when its words were changed behind the approval', () => {
    const approved = approvePreparation(prepare(draft), NOW);
    const tampered = { ...approved, draft: { ...approved.draft, sentence: 'Το παπί τρώει μια πίτα.' } };
    const read = readPreparation(stored(tampered), check);
    expect(read?.draft.sentence).toBe('Το παπί τρώει μια πίτα.');
    expect(read?.approval).toBeNull();
  });

  it('is not approved when the approval is not one', () => {
    for (const approval of [{ draftHash: 'x', by: 'child', at: NOW }, { by: 'guardian', at: NOW }, 'yes', 1]) {
      expect(readPreparation(stored({ lessonId: 'papi', draft, approval }), check)?.approval).toBeNull();
    }
  });

  it('is nothing when the picture is not valid for this lesson', () => {
    expect(readPreparation(stored({ lessonId: 'pita', draft: { ...draft, lessonId: 'pita' }, approval: null }), check)).toBeNull();
    expect(readPreparation(stored({ lessonId: 'papi', draft: { ...draft, sentence: 'Χωρίς τη λέξη.' }, approval: null }), check)).toBeNull();
    expect(readPreparation(stored({ lessonId: 'papi', draft: { ...draft, scene: null }, approval: null }), check)).toBeNull();
    expect(readPreparation(null, check)).toBeNull();
    expect(readPreparation('papi', check)).toBeNull();
  });
});

describe('the pages of preparing a lesson', () => {
  it('are walked in order: what the child loves, the picture, ready', () => {
    expect(PREPARATION_STEPS).toEqual(['interest', 'preview', 'ready']);
  });

  it('open only as far as the preparation has come', () => {
    expect(PREPARATION_STEPS.map((step) => stepOpen(null, step))).toEqual([true, false, false]);
    expect(PREPARATION_STEPS.map((step) => stepOpen(prepare(draft), step))).toEqual([true, true, false]);
    expect(PREPARATION_STEPS.map((step) => stepOpen(approvePreparation(prepare(draft), NOW), step))).toEqual([true, true, true]);
  });
});
