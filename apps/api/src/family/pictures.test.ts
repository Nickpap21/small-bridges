import type { GenerationRequest, GeneratorAnswer, Preparation } from '@small-bridges/domain';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { aiKeys, generations } from '../db/schema';
import { fakeGenerator } from '../generation/fake';
import type { Generator } from '../generation/generator';
import { testServer } from '../testing';

const HOUR = 60 * 60 * 1000;
const yannis = { name: { article: 'ο', nominative: 'Γιάννης', vocative: 'Γιάννη', genitive: 'Γιάννη' }, token: 'triangle', writingMode: 'trace', sound: 'normal', motion: 'calm' };
const KEY = 'sk-ant-api03-abcdefghijklmnopqrstuvwxyz';

/** A generator a test can script: it remembers what it was asked and answers with whatever is next. */
function scripted() {
  const fake = fakeGenerator();
  const asked: GenerationRequest[] = [];
  const next: (GeneratorAnswer | ((signal: AbortSignal) => Promise<GeneratorAnswer>))[] = [];
  const generator: Generator = {
    generate(request, signal) {
      asked.push(request);
      const answer = next.shift();
      if (answer === undefined) return fake.generate(request, signal);
      return typeof answer === 'function' ? answer(signal) : Promise.resolve(answer);
    },
  };
  return { generator, asked, next };
}

const owner = scripted();
const own = { ...scripted(), keys: [] as { provider: string; key: string }[] };
let server: Awaited<ReturnType<typeof testServer>>;
type Visitor = ReturnType<typeof server.visitor>;
let startedAt = 0;

// One server for the file: starting a database for every test would take a minute. What a test may leave behind is cleared instead.
beforeAll(async () => {
  server = await testServer({
    owner: owner.generator,
    withKey: (provider, key) => {
      own.keys.push({ provider, key });
      return own.generator;
    },
    dailyCap: 3,
    dailyCeiling: 5,
  });
  startedAt = server.clock.now;
});

beforeEach(async () => {
  for (const script of [owner, own]) {
    script.asked.length = 0;
    script.next.length = 0;
  }
  own.keys.length = 0;
  server.clock.now = startedAt;
  await server.db.delete(generations);
  await server.db.delete(aiKeys);
});

let nth = 0;
async function guardian(): Promise<Visitor> {
  const visitor = server.visitor();
  nth += 1;
  await visitor.signIn(`pictures${nth}@example.gr`);
  await visitor.put('/family/child', { child: yannis });
  return visitor;
}
const ask = (visitor: Visitor, interest: unknown = 'τους δεινόσαυρους', lesson = 'papi') => visitor.post(`/family/preparations/${lesson}/generation`, { interest });
const json = async (response: Response) => (await response.json()) as Record<string, unknown>;

describe('asking for a picture', () => {
  it('needs a signed-in guardian', async () => {
    expect((await ask(server.visitor())).status).toBe(401);
    expect(owner.asked).toHaveLength(0);
  });

  it('gives a picture about the interest, for this lesson, that nobody has approved', async () => {
    const visitor = await guardian();
    const response = await ask(visitor);
    expect(response.status).toBe(200);
    const { preparation, left } = (await json(response)) as { preparation: Preparation; left: number };
    expect(preparation.lessonId).toBe('papi');
    expect(preparation.draft.interest).toBe('τους δεινόσαυρους');
    expect(preparation.draft.sentence).toContain('παπί');
    expect(preparation.approval).toBeNull();
    expect(left).toBe(2);
  });

  it('keeps the picture and the interest with the family', async () => {
    const visitor = await guardian();
    await ask(visitor);
    const family = (await json(await visitor.get('/family'))) as { interest: string; preparations: Preparation[] };
    expect(family.interest).toBe('τους δεινόσαυρους');
    expect(family.preparations.map((preparation) => [preparation.lessonId, preparation.draft.interest, preparation.approval])).toEqual([['papi', 'τους δεινόσαυρους', null]]);
  });

  it('cannot be sent to the child until the guardian approves it', async () => {
    const visitor = await guardian();
    await ask(visitor);
    expect((await visitor.post('/family/sent', { lessonId: 'papi' })).status).toBe(409);
    expect((await visitor.post('/family/preparations/papi/approval')).status).toBe(200);
    expect((await visitor.post('/family/sent', { lessonId: 'papi' })).status).toBe(200);
  });

  it('replaces a picture that was approved, and its approval with it', async () => {
    const visitor = await guardian();
    await ask(visitor);
    await visitor.post('/family/preparations/papi/approval');
    const again = (await json(await ask(visitor))) as { preparation: Preparation };
    expect(again.preparation.approval).toBeNull();
    expect((await visitor.post('/family/sent', { lessonId: 'papi' })).status).toBe(409);
  });

  it('tells the model the word, the interest and the colours, and nothing about the child or the family', async () => {
    const visitor = await guardian();
    await ask(visitor, '  τους   <b>δεινόσαυρους</b> ');
    expect(owner.asked).toHaveLength(1);
    const sent = JSON.stringify(owner.asked[0]);
    expect(owner.asked[0]?.interest).toBe('τους bδεινόσαυρουςb');
    expect(owner.asked[0]?.lesson.word).toBe('παπί');
    for (const secret of ['Γιάννη', 'triangle', 'pictures', 'example.gr']) expect(sent).not.toContain(secret);
    expect(Object.keys(owner.asked[0] ?? {}).sort()).toEqual(['interest', 'lesson', 'palette']);
  });

  it.each([
    ['no interest', ''],
    ['an interest of nothing but signs', '<<<>>>'],
    ['an interest that is not text', { text: 'τρένα' }],
  ])('does not ask a model with %s', async (_, interest) => {
    const visitor = await guardian();
    const response = await ask(visitor, interest);
    expect(response.status).toBe(400);
    expect(await json(response)).toEqual({ error: 'bad-interest' });
    expect(owner.asked).toHaveLength(0);
  });

  it('does not know a lesson that is not in the book', async () => {
    const visitor = await guardian();
    expect((await ask(visitor, 'τα τρένα', 'no-such')).status).toBe(404);
    expect(owner.asked).toHaveLength(0);
  });
});

describe('what a model may not do', () => {
  /** A picture that is fine, to be spoiled one way at a time. */
  async function fine(): Promise<Record<string, unknown>> {
    const answer = await fakeGenerator().generate({ lesson: { word: 'παπί', article: 'το', objectDescription: '', objectAspect: 1 }, interest: 'x', palette: [] }, new AbortController().signal);
    if (!answer.ok) throw new Error('the fake gave nothing');
    return answer.output as Record<string, unknown>;
  }

  it.each([
    ['a sentence without the word', { sentence: 'Τα παπιά κολυμπούν.' }],
    ['markup in the sentence', { sentence: 'Το παπί <img src=x onerror=alert(1)>' }],
    ['a caption without the word', { caption: { tag: 'ΛΙΜΝΗ', text: 'Να η λίμνη!' } }],
    ['a picture of nothing', { scene: { background: 'sky', objects: [], lessonObject: { x: 0, y: 0, w: 200 } } }],
    ['a shape the app does not draw', { scene: { background: 'sky', objects: [{ word: '', shapes: [{ t: 'image', href: 'https://example.com/x.png' }] }], lessonObject: { x: 0, y: 0, w: 200 } } }],
  ])('refuses %s whole, and keeps what the family had', async (_, change) => {
    const visitor = await guardian();
    await ask(visitor);
    const before = (await json(await visitor.get('/family'))).preparations;
    owner.next.push({ ok: true, output: { ...(await fine()), ...change } });
    const response = await ask(visitor, 'τα τρένα');
    expect(response.status).toBe(502);
    expect(await json(response)).toMatchObject({ error: 'unreadable' });
    const after = await json(await visitor.get('/family'));
    expect(after.preparations).toEqual(before);
    expect(after.interest).toBe('τους δεινόσαυρους');
  });

  it.each(['text', 42, null, []])('refuses an answer that is not an object: %j', async (output) => {
    const visitor = await guardian();
    owner.next.push({ ok: true, output });
    expect((await ask(visitor)).status).toBe(502);
    expect((await json(await visitor.get('/family'))).preparations).toEqual([]);
  });

  it('cannot approve its own picture', async () => {
    const visitor = await guardian();
    owner.next.push({ ok: true, output: { ...(await fine()), approval: { draftHash: 'anything', by: 'guardian', at: '2026-12-10T09:00:00Z' }, approved: true } });
    const { preparation } = (await json(await ask(visitor))) as { preparation: Preparation };
    expect(preparation.approval).toBeNull();
    expect((await visitor.post('/family/sent', { lessonId: 'papi' })).status).toBe(409);
  });

  it('cannot move its picture to another lesson', async () => {
    const visitor = await guardian();
    owner.next.push({ ok: true, output: { ...(await fine()), lesson: 'pita', lessonId: 'pita', word: 'πίτα' } });
    const { preparation } = (await json(await ask(visitor))) as { preparation: Preparation };
    expect(preparation.lessonId).toBe('papi');
    expect((await json(await visitor.get('/family'))).preparations).toHaveLength(1);
  });

  it('says so when the interest does not fit a child’s lesson', async () => {
    const visitor = await guardian();
    owner.next.push({ ok: true, output: { ...(await fine()), fits: false } });
    const response = await ask(visitor);
    expect(response.status).toBe(422);
    expect(await json(response)).toMatchObject({ error: 'declined' });
    owner.next.push({ ok: false, why: 'refused' });
    expect((await ask(visitor)).status).toBe(422);
  });
});

describe('when the provider gives nothing', () => {
  it.each([
    ['is busy', 'busy', 503, 'unavailable'],
    ['cannot be reached', 'unavailable', 503, 'unavailable'],
    ['gives an answer nobody can read', 'unreadable', 502, 'unreadable'],
    ['does not take the owner’s key', 'key', 503, 'unavailable'],
  ] as const)('says so when it %s', async (_, why, status, error) => {
    const visitor = await guardian();
    owner.next.push({ ok: false, why });
    const response = await ask(visitor);
    expect(response.status).toBe(status);
    expect(await json(response)).toMatchObject({ error });
  });

  it('does not count against the family what the provider never made', async () => {
    const visitor = await guardian();
    for (const why of ['busy', 'unavailable', 'key'] as const) {
      owner.next.push({ ok: false, why });
      await ask(visitor);
    }
    expect(await json(await visitor.get('/family/ai'))).toMatchObject({ left: 3, service: 'fake' });
  });

  it('counts what the provider made, even when it could not be used', async () => {
    const visitor = await guardian();
    owner.next.push({ ok: false, why: 'unreadable' });
    await ask(visitor);
    owner.next.push({ ok: false, why: 'refused' });
    await ask(visitor);
    expect((await json(await visitor.get('/family/ai'))).left).toBe(1);
  });

  it('says that pictures are not set up when the owner has no key and the family has none', async () => {
    const bare = await testServer({ owner: null });
    const visitor = bare.visitor();
    await visitor.signIn('bare@example.gr');
    const response = await ask(visitor);
    expect(response.status).toBe(503);
    expect(await json(response)).toEqual({ error: 'not-set-up' });
    expect(await json(await visitor.get('/family/ai'))).toMatchObject({ ready: false, left: null });
  });
});

describe('one at a time, and stopping', () => {
  it('does not start a second picture for a family while the first is being made', async () => {
    const visitor = await guardian();
    let finish: (answer: GeneratorAnswer) => void = () => undefined;
    owner.next.push(() => new Promise<GeneratorAnswer>((resolve) => (finish = resolve)));
    const first = ask(visitor);
    await new Promise((resolve) => setTimeout(resolve, 20));
    const second = await ask(visitor);
    expect(second.status).toBe(409);
    expect(await json(second)).toEqual({ error: 'in-progress' });
    finish({ ok: false, why: 'unavailable' });
    expect((await first).status).toBe(503);
    expect((await ask(visitor)).status).toBe(200);
  });

  it('lets another family ask meanwhile', async () => {
    const one = await guardian();
    const other = await guardian();
    let finish: (answer: GeneratorAnswer) => void = () => undefined;
    owner.next.push(() => new Promise<GeneratorAnswer>((resolve) => (finish = resolve)));
    const first = ask(one);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect((await ask(other)).status).toBe(200);
    finish({ ok: false, why: 'unavailable' });
    await first;
  });

  it('stops asking the model when the guardian stops waiting, and keeps nothing', async () => {
    const visitor = await guardian();
    const stop = new AbortController();
    let stopped = false;
    owner.next.push(
      (signal) =>
        new Promise<GeneratorAnswer>((resolve) => {
          signal.addEventListener('abort', () => {
            stopped = true;
            resolve({ ok: false, why: 'stopped' });
          });
        }),
    );
    const pending = visitor.raw('POST', '/family/preparations/papi/generation', { interest: 'τα τρένα' }, {}, stop.signal);
    await new Promise((resolve) => setTimeout(resolve, 20));
    stop.abort();
    await pending.catch(() => undefined);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(stopped).toBe(true);
    expect((await json(await visitor.get('/family'))).preparations).toEqual([]);
    expect((await ask(visitor)).status).toBe(200);
  });
});

describe('the family’s allowance on the owner’s key', () => {
  it('is told with every picture, and ends', async () => {
    const visitor = await guardian();
    for (const left of [2, 1, 0]) expect((await json(await ask(visitor))).left).toBe(left);
    const response = await ask(visitor);
    expect(response.status).toBe(429);
    expect(await json(response)).toEqual({ error: 'allowance', nextAt: server.clock.now + 24 * HOUR });
    expect(owner.asked).toHaveLength(3);
  });

  it('comes back as the day passes', async () => {
    const visitor = await guardian();
    await ask(visitor);
    server.clock.now += 2 * HOUR;
    await ask(visitor);
    await ask(visitor);
    expect((await ask(visitor)).status).toBe(429);
    server.clock.now += 22 * HOUR + 1;
    expect((await json(await visitor.get('/family/ai'))).left).toBe(1);
    expect((await ask(visitor)).status).toBe(200);
  });

  it('is each family’s own', async () => {
    const one = await guardian();
    for (let turn = 0; turn < 3; turn += 1) await ask(one);
    const other = await guardian();
    expect((await json(await other.get('/family/ai'))).left).toBe(3);
    expect((await ask(other)).status).toBe(200);
  });

  it('stops for everyone when all families together reach what the owner allows in a day', async () => {
    const one = await guardian();
    const two = await guardian();
    for (let turn = 0; turn < 3; turn += 1) await ask(one);
    await ask(two);
    await ask(two);
    const response = await ask(two);
    expect(response.status).toBe(503);
    expect(await json(response)).toEqual({ error: 'full' });
  });

  it('keeps only times, and only for a day', async () => {
    const visitor = await guardian();
    await ask(visitor);
    const rows = await server.db.select().from(generations);
    expect(rows).toHaveLength(1);
    expect(Object.keys(rows[0] ?? {}).sort()).toEqual(['familyId', 'id', 'madeAt']);
    server.clock.now += 25 * HOUR;
    await ask(visitor);
    expect(await server.db.select().from(generations)).toHaveLength(1);
  });
});

describe('the family’s own key', () => {
  it('is kept encrypted and never given back', async () => {
    const visitor = await guardian();
    const response = await visitor.put('/family/ai/key', { provider: 'anthropic', key: `  ${KEY}  ` });
    expect(response.status).toBe(200);
    expect(await json(response)).toEqual({ ownKey: { provider: 'anthropic', ending: 'wxyz' } });

    const [row] = await server.db.select().from(aiKeys);
    expect(row?.sealed).not.toContain(KEY);
    expect(JSON.stringify(row)).not.toContain(KEY);

    for (const path of ['/family/ai', '/family', '/family/export', '/auth/me']) {
      expect(await (await visitor.get(path)).text()).not.toContain(KEY);
    }
    expect(await json(await visitor.get('/family/ai'))).toMatchObject({ ownKey: { provider: 'anthropic', ending: 'wxyz' }, service: 'anthropic' });
  });

  it('is what pictures are made with, and they do not count against the allowance', async () => {
    const visitor = await guardian();
    await visitor.put('/family/ai/key', { provider: 'openai', key: KEY });
    for (let turn = 0; turn < 5; turn += 1) expect((await ask(visitor)).status).toBe(200);
    expect(own.keys).toEqual(Array.from({ length: 5 }, () => ({ provider: 'openai', key: KEY })));
    expect(own.asked).toHaveLength(5);
    expect(owner.asked).toHaveLength(0);
    expect(await server.db.select().from(generations)).toHaveLength(0);
    expect(await json(await visitor.get('/family/ai'))).toMatchObject({ ready: true, left: null });
  });

  it('works where the owner has no key at all', async () => {
    const bare = await testServer({ owner: null, withKey: () => own.generator });
    const visitor = bare.visitor();
    await visitor.signIn('ownkey@example.gr');
    await visitor.put('/family/ai/key', { provider: 'google', key: KEY });
    expect((await ask(visitor)).status).toBe(200);
  });

  it('is said to be wrong when the provider does not take it, and the owner’s key is not used instead', async () => {
    const visitor = await guardian();
    await visitor.put('/family/ai/key', { provider: 'anthropic', key: KEY });
    own.next.push({ ok: false, why: 'key' });
    const response = await ask(visitor);
    expect(response.status).toBe(409);
    expect(await json(response)).toEqual({ error: 'own-key' });
    expect(owner.asked).toHaveLength(0);
  });

  it('can be taken away again', async () => {
    const visitor = await guardian();
    await visitor.put('/family/ai/key', { provider: 'anthropic', key: KEY });
    expect((await visitor.delete('/family/ai/key')).status).toBe(204);
    expect(await server.db.select().from(aiKeys)).toHaveLength(0);
    expect((await json(await visitor.get('/family/ai'))).ownKey).toBeNull();
    await ask(visitor);
    expect(owner.asked).toHaveLength(1);
  });

  it('is replaced by a newer one', async () => {
    const visitor = await guardian();
    await visitor.put('/family/ai/key', { provider: 'anthropic', key: KEY });
    await visitor.put('/family/ai/key', { provider: 'google', key: `${KEY}0001` });
    expect(await server.db.select().from(aiKeys)).toHaveLength(1);
    expect((await json(await visitor.get('/family/ai'))).ownKey).toEqual({ provider: 'google', ending: '0001' });
  });

  it.each([
    ['a provider the app does not know', { provider: 'compatible', key: KEY }, 'bad-provider'],
    ['an address instead of a provider', { provider: 'http://169.254.169.254/', key: KEY }, 'bad-provider'],
    ['a key with a line break in it', { provider: 'anthropic', key: 'sk-ant-abcdefghij\r\nX-Other: klmnopqrstuvwxyz' }, 'bad-key'],
    ['a key that is too short', { provider: 'anthropic', key: 'sk-1' }, 'bad-key'],
    ['no key', { provider: 'anthropic' }, 'bad-key'],
  ])('is not kept when it comes with %s', async (_, body, error) => {
    const visitor = await guardian();
    const response = await visitor.put('/family/ai/key', body);
    expect(response.status).toBe(400);
    expect(await json(response)).toEqual({ error });
    expect(await server.db.select().from(aiKeys)).toHaveLength(0);
  });

  it('belongs to one family and is not another’s', async () => {
    const one = await guardian();
    const other = await guardian();
    await one.put('/family/ai/key', { provider: 'anthropic', key: KEY });
    expect((await json(await other.get('/family/ai'))).ownKey).toBeNull();
    await ask(other);
    expect(own.asked).toHaveLength(0);
  });

  it('goes when the family is deleted, with the count of its pictures', async () => {
    const visitor = await guardian();
    await visitor.put('/family/ai/key', { provider: 'anthropic', key: KEY });
    await visitor.delete('/family/ai/key');
    await ask(visitor);
    await visitor.put('/family/ai/key', { provider: 'anthropic', key: KEY });
    expect((await visitor.delete('/family')).status).toBe(204);
    expect(await server.db.select().from(aiKeys)).toHaveLength(0);
    expect(await server.db.select().from(generations)).toHaveLength(0);
  });

  it('is in the family’s export only as its provider and its ending', async () => {
    const visitor = await guardian();
    await visitor.put('/family/ai/key', { provider: 'anthropic', key: KEY });
    await visitor.delete('/family/ai/key');
    await ask(visitor);
    await visitor.put('/family/ai/key', { provider: 'anthropic', key: KEY });
    const exported = (await json(await visitor.get('/family/export'))) as { pictures?: unknown };
    expect(exported.pictures).toEqual({ ownKey: { provider: 'anthropic', ending: 'wxyz' }, askedAt: [new Date(server.clock.now).toISOString()] });
  });
});

describe('what a guardian is told about pictures', () => {
  it('is whether they can be made, how many are left, and which keys a family may bring', async () => {
    const visitor = await guardian();
    expect(await json(await visitor.get('/family/ai'))).toEqual({ ready: true, ownKey: null, service: 'fake', providers: ['anthropic', 'openai', 'google'], cap: 3, left: 3, nextAt: null });
  });

  it('needs a signed-in guardian', async () => {
    expect((await server.visitor().get('/family/ai')).status).toBe(401);
    expect((await server.visitor().put('/family/ai/key', { provider: 'anthropic', key: KEY })).status).toBe(401);
    expect((await server.visitor().delete('/family/ai/key')).status).toBe(401);
  });
});
