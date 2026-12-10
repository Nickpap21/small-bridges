import { draftFromGeneration, generationRequest } from '@small-bridges/domain';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { draftCheck, loadLibrary } from '../curriculum/library';
import { fakeGenerator } from './fake';

const library = loadLibrary(join(import.meta.dirname, '../../../../content'));
const waiting = () => new AbortController().signal;

describe('the generator that reaches nobody', () => {
  it.each(['papi', 'pita', 'patata'])('gives a picture the domain accepts for «%s», three times over', async (lessonId) => {
    const lesson = library.find(lessonId);
    if (!lesson) throw new Error('no such lesson');
    const request = generationRequest(lesson.lesson, lesson.object, 'τα τρένα');
    if (!request) throw new Error('no request');
    const generator = fakeGenerator();
    for (let turn = 0; turn < 3; turn += 1) {
      const answer = await generator.generate(request, waiting());
      const result = answer.ok ? draftFromGeneration(answer.output, draftCheck(lesson), request.interest) : null;
      expect(result).toMatchObject({ ok: true });
    }
  });

  it('gives another picture when asked again, and the same ones to everyone in the same order', async () => {
    const lesson = library.find('papi');
    const request = lesson && generationRequest(lesson.lesson, lesson.object, 'τα τρένα');
    if (!request) throw new Error('no request');
    const one = fakeGenerator();
    const first = await one.generate(request, waiting());
    const second = await one.generate(request, waiting());
    expect(second).not.toEqual(first);
    expect(await fakeGenerator().generate(request, waiting())).toEqual(first);
  });

  it('does nothing for someone who already stopped waiting', async () => {
    const lesson = library.find('papi');
    const request = lesson && generationRequest(lesson.lesson, lesson.object, 'τα τρένα');
    if (!request) throw new Error('no request');
    const stop = new AbortController();
    stop.abort();
    expect(await fakeGenerator().generate(request, stop.signal)).toEqual({ ok: false, why: 'stopped' });
  });
});
