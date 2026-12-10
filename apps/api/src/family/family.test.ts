import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readLessonPackage, type LessonPackage, type Preparation } from '@small-bridges/domain';
import { beforeAll, describe, expect, it } from 'vitest';
import { children, devices, families, guardians, pairings, preparations, sentLessons, sessions } from '../db/schema';
import { testServer } from '../testing';

const MINUTE = 60_000;

let server: Awaited<ReturnType<typeof testServer>>;
beforeAll(async () => {
  server = await testServer();
});

type Visitor = ReturnType<typeof server.visitor>;

/** A picture the team wrote, as the app would send it. */
function draft(file: string) {
  const { lesson, interest, sentence, caption, description, scene } = JSON.parse(readFileSync(join(import.meta.dirname, '../../../../content/drafts', `${file}.json`), 'utf8')) as Record<string, unknown>;
  return { lessonId: lesson, interest, sentence, caption, description, scene };
}

const yannis = { name: { article: 'ο', nominative: 'Γιάννης', vocative: 'Γιάννη', genitive: 'Γιάννη' }, token: 'triangle', writingMode: 'trace', sound: 'normal', motion: 'calm' };

let nth = 0;
/** A guardian of a new family, signed in. */
async function guardian(): Promise<Visitor> {
  const visitor = server.visitor();
  nth += 1;
  await visitor.signIn(`guardian${nth}@example.gr`);
  return visitor;
}

/** A guardian whose family has a child and an approved picture for «παπί». */
async function ready(): Promise<Visitor> {
  const visitor = await guardian();
  await visitor.put('/family/child', { child: yannis });
  await visitor.put('/family/preparations/papi', { draft: draft('papi-trains') });
  await visitor.post('/family/preparations/papi/approval');
  return visitor;
}

/** A tablet that asks to be paired, and the guardian typing its code. */
async function pair(visitor: Visitor): Promise<Visitor> {
  const tablet = server.visitor();
  const started = (await (await tablet.post('/pairings')).json()) as { id: string; code: string; secret: string };
  await visitor.post('/family/devices', { code: started.code });
  const { token } = (await (await tablet.post(`/pairings/${started.id}/collect`, { secret: started.secret })).json()) as { token: string };
  tablet.holdToken(token);
  return tablet;
}

const family = async (visitor: Visitor) =>
  (await (await visitor.get('/family')).json()) as {
    child: { name: { nominative: string }; stageOrder: string[] } | null;
    interest: string | null;
    currentLesson: string | null;
    preparations: Preparation[];
    sent: { packageId: string; lessonId: string } | null;
    devices: { id: string; hasSent: boolean }[];
  };

describe('a family’s work', () => {
  it('starts empty', async () => {
    expect(await family(await guardian())).toEqual({ child: null, interest: null, currentLesson: null, preparations: [], sent: null, voice: [], devices: [] });
  });

  it('keeps the child’s settings as the domain cleans them, and refuses a child without a name', async () => {
    const visitor = await guardian();
    const response = await visitor.put('/family/child', { child: { ...yannis, name: { nominative: '<b>Γιάννης</b>' }, token: 'star', stageOrder: ['show', 'play'] } });
    expect(response.status).toBe(200);
    const { child } = await family(visitor);
    expect(child?.name).toEqual({ article: 'η', nominative: 'bΓιάννηςb', vocative: 'bΓιάννηςb', genitive: 'bΓιάννηςb' });
    expect(child).toMatchObject({ token: 'triangle' });
    expect(child?.stageOrder).toEqual(['play', 'see', 'listen', 'solve', 'write', 'make', 'read', 'show']);

    const refused = await visitor.put('/family/child', { child: { name: { nominative: '123' } } });
    expect(refused.status).toBe(400);
    expect(await refused.json()).toEqual({ error: 'bad-child' });
  });

  it('keeps what the child loves as plain words', async () => {
    const visitor = await guardian();
    expect((await visitor.put('/family/interest', { interest: ' τα <i>τρένα</i> ' })).status).toBe(200);
    expect((await family(visitor)).interest).toBe('τα iτρέναi');
    expect((await visitor.put('/family/interest', { interest: '<>' })).status).toBe(400);
  });

  it('keeps a picture for a lesson unapproved, whatever the device says about approval', async () => {
    const visitor = await guardian();
    const response = await visitor.put('/family/preparations/papi', { draft: draft('papi-trains'), approval: { draftHash: 'anything', by: 'editor', at: '2026-12-10T08:00:00Z' } });
    expect(response.status).toBe(200);
    const [kept] = (await family(visitor)).preparations;
    expect(kept).toMatchObject({ lessonId: 'papi', approval: null, draft: { interest: 'τα τρένα', sentence: 'Το παπί ταξιδεύει με το τρένο.' } });
  });

  it('refuses a picture that is not a picture of that lesson, or whose words are not plain words with the lesson’s word', async () => {
    const visitor = await guardian();
    const trains = draft('papi-trains');
    const refused = async (path: string, sent: unknown, status: number, error: string) => {
      const response = await visitor.put(path, { draft: sent });
      expect([response.status, await response.json()]).toEqual([status, { error }]);
    };
    await refused('/family/preparations/pita', trains, 400, 'bad-draft');
    await refused('/family/preparations/nothing', trains, 404, 'no-such-lesson');
    await refused('/family/preparations/papi', { ...trains, sentence: 'Το τρένο φεύγει.' }, 400, 'bad-draft');
    await refused('/family/preparations/papi', { ...trains, sentence: 'Το παπί <script>alert(1)</script>' }, 400, 'bad-draft');
    await refused('/family/preparations/papi', { ...trains, scene: { background: 'sky', objects: [] } }, 400, 'bad-draft');
    await refused('/family/preparations/papi', null, 400, 'bad-draft');
    expect((await family(visitor)).preparations).toEqual([]);
  });

  it('an approval is the server’s own stamp, with the server’s time', async () => {
    const visitor = await guardian();
    expect((await visitor.post('/family/preparations/papi/approval')).status).toBe(409);
    await visitor.put('/family/preparations/papi', { draft: draft('papi-trains') });
    const response = await visitor.post('/family/preparations/papi/approval');
    const { preparation } = (await response.json()) as { preparation: Preparation };
    expect(preparation.approval).toMatchObject({ by: 'guardian', at: new Date(server.clock.now).toISOString() });
  });

  it('new words withdraw the approval; the same words keep it', async () => {
    const visitor = await ready();
    const trains = draft('papi-trains');
    await visitor.put('/family/preparations/papi', { draft: trains });
    expect((await family(visitor)).preparations[0]?.approval).not.toBeNull();
    await visitor.put('/family/preparations/papi', { draft: { ...trains, sentence: 'Το παπί πάει βόλτα με το τρένο.' } });
    expect((await family(visitor)).preparations[0]?.approval).toBeNull();
  });

  it('is its own: another family sees none of it', async () => {
    await ready();
    expect(await family(await guardian())).toMatchObject({ child: null, preparations: [] });
  });

  it('what was stored is read again through the domain: a row changed by hand comes back cleaned, or not at all', async () => {
    const visitor = await ready();
    await server.db.update(preparations).set({ preparation: { lessonId: 'papi', draft: { ...draft('papi-trains'), sentence: 'Το παπί <img src=x onerror=alert(1)>' }, approval: null } });
    await server.db.update(children).set({ settings: { name: { nominative: '<script>' } } });
    expect(await family(visitor)).toMatchObject({ child: { name: { nominative: 'script' } }, preparations: [] });
    await server.db.delete(preparations);
    await server.db.delete(children);
  });
});

describe('sending a lesson', () => {
  it('is refused until there is a child, a picture, and the guardian’s approval of exactly that picture', async () => {
    const visitor = await guardian();
    const refused = async (lessonId: unknown, status: number, error: string) => {
      const response = await visitor.post('/family/sent', { lessonId });
      expect([response.status, await response.json()]).toEqual([status, { error }]);
    };
    await refused('nothing', 404, 'no-such-lesson');
    await refused(42, 404, 'no-such-lesson');
    await refused('papi', 409, 'no-child');
    await visitor.put('/family/child', { child: yannis });
    await refused('papi', 409, 'not-prepared');
    await visitor.put('/family/preparations/papi', { draft: draft('papi-trains') });
    await refused('papi', 409, 'not-approved');
    await visitor.post('/family/preparations/papi/approval');
    await visitor.put('/family/preparations/papi', { draft: { ...draft('papi-trains'), sentence: 'Το παπί πάει βόλτα με το τρένο.' } });
    await refused('papi', 409, 'not-approved');
    expect(await server.db.select().from(sentLessons)).toEqual([]);
  });

  it('seals the approved picture with the child’s settings and the server’s own curriculum', async () => {
    const visitor = await ready();
    const response = await visitor.post('/family/sent', { lessonId: 'papi' });
    expect(response.status).toBe(200);
    const { packageId } = (await response.json()) as { packageId: string };
    expect(await family(visitor)).toMatchObject({ currentLesson: 'papi', sent: { packageId, lessonId: 'papi' } });
    const [row] = await server.db.select().from(sentLessons);
    const sealed = readLessonPackage(row?.package);
    expect(sealed).toMatchObject({ id: packageId, book: 'Γλώσσα Α΄', child: { name: { vocative: 'Γιάννη' } }, draft: { interest: 'τα τρένα' }, approval: { by: 'guardian' }, lesson: { word: 'παπί' }, object: { id: 'duck' } });
    await server.db.delete(sentLessons);
  });
});

describe('pairing a tablet', () => {
  it('starts on the tablet with a six-digit code, and waits', async () => {
    const tablet = server.visitor();
    const response = await tablet.post('/pairings');
    expect(response.status).toBe(201);
    const started = (await response.json()) as { id: string; code: string; secret: string; expiresAt: number };
    expect(started.code).toMatch(/^[0-9]{6}$/);
    expect(started.expiresAt).toBe(server.clock.now + 10 * MINUTE);
    const waiting = await tablet.post(`/pairings/${started.id}/collect`, { secret: started.secret });
    expect([waiting.status, await waiting.json()]).toEqual([202, { state: 'waiting' }]);
    // The secret is kept only as a hash.
    expect(JSON.stringify(await server.db.select().from(pairings))).not.toContain(started.secret);
  });

  it('once a signed-in guardian types the code, the tablet collects a token of its own, once', async () => {
    const visitor = await ready();
    const tablet = server.visitor();
    const started = (await (await tablet.post('/pairings')).json()) as { id: string; code: string; secret: string };
    expect((await visitor.post('/family/devices', { code: `${started.code.slice(0, 3)} ${started.code.slice(3)}` })).status).toBe(204);

    const collected = await tablet.post(`/pairings/${started.id}/collect`, { secret: started.secret });
    expect(collected.status).toBe(200);
    const { token } = (await collected.json()) as { token: string };
    expect(token).toMatch(/^[\w-]{43}$/);
    expect((await tablet.post(`/pairings/${started.id}/collect`, { secret: started.secret })).status).toBe(410);

    expect((await family(visitor)).devices).toHaveLength(1);
    const kept = await server.db.select().from(devices);
    expect(JSON.stringify(kept)).not.toContain(token);
    // Nothing about the tablet itself is kept.
    expect(Object.keys(kept[0] ?? {}).sort()).toEqual(['familyId', 'holds', 'id', 'pairedAt', 'tokenHash']);
  });

  it('only the tablet that started the pairing can collect', async () => {
    const visitor = await guardian();
    const started = (await (await server.visitor().post('/pairings')).json()) as { id: string; code: string; secret: string };
    await visitor.post('/family/devices', { code: started.code });
    const stranger = server.visitor();
    for (const secret of ['guess', '', null, started.code]) expect((await stranger.post(`/pairings/${started.id}/collect`, { secret })).status).toBe(410);
    expect((await stranger.post('/pairings/not-an-id/collect', { secret: started.secret })).status).toBe(410);
    expect((await stranger.post(`/pairings/${started.id}/collect`, { secret: started.secret })).status).toBe(200);
  });

  it('a code cannot be typed by someone who is not signed in', async () => {
    const started = (await (await server.visitor().post('/pairings')).json()) as { code: string };
    expect((await server.visitor().post('/family/devices', { code: started.code })).status).toBe(401);
  });

  it('a code is over after ten minutes, for the guardian and for the tablet', async () => {
    const visitor = await guardian();
    const tablet = server.visitor();
    const started = (await (await tablet.post('/pairings')).json()) as { id: string; code: string; secret: string };
    server.clock.now += 10 * MINUTE;
    const late = await visitor.post('/family/devices', { code: started.code });
    expect([late.status, await late.json()]).toEqual([404, { error: 'no-such-code' }]);
    expect((await tablet.post(`/pairings/${started.id}/collect`, { secret: started.secret })).status).toBe(410);
  });

  it('a guardian may try five codes in ten minutes; after that even a right one is refused until the time has passed', async () => {
    const visitor = await guardian();
    const started = (await (await server.visitor().post('/pairings')).json()) as { code: string };
    const wrong = started.code === '000000' ? '111111' : '000000';
    for (let tries = 0; tries < 5; tries += 1) expect((await visitor.post('/family/devices', { code: wrong })).status).toBe(404);
    const sixth = await visitor.post('/family/devices', { code: started.code });
    expect([sixth.status, await sixth.json()]).toEqual([429, { error: 'too-many' }]);
    expect((await visitor.post('/family/devices', { code: 'abc' })).status).toBe(400);
    server.clock.now += 9 * MINUTE;
    const fresh = (await (await server.visitor().post('/pairings')).json()) as { code: string };
    server.clock.now += MINUTE;
    expect((await visitor.post('/family/devices', { code: fresh.code })).status).toBe(204);
  });
});

describe('a paired tablet', () => {
  it('gets nothing until a lesson is sent, then the sealed package, which the domain accepts as it would its own storage', async () => {
    const visitor = await ready();
    const tablet = await pair(visitor);
    expect((await tablet.get('/device/lesson')).status).toBe(204);

    const { packageId } = (await (await visitor.post('/family/sent', { lessonId: 'papi' })).json()) as { packageId: string };
    const response = await tablet.get('/device/lesson');
    expect(response.status).toBe(200);
    const received = readLessonPackage(((await response.json()) as { package: unknown }).package);
    expect(received).toMatchObject({ id: packageId, lesson: { word: 'παπί' }, child: { name: { nominative: 'Γιάννης' } } });
  });

  it('tells the server which lesson it holds, so the guardian can see that it arrived', async () => {
    const visitor = await ready();
    const tablet = await pair(visitor);
    const { packageId } = (await (await visitor.post('/family/sent', { lessonId: 'papi' })).json()) as { packageId: string };
    expect((await family(visitor)).devices).toEqual([{ id: expect.any(String) as string, hasSent: false }]);
    expect((await tablet.put('/device/holds', { packageId })).status).toBe(204);
    expect((await family(visitor)).devices[0]?.hasSent).toBe(true);
    expect((await tablet.put('/device/holds', { packageId: '<script>' })).status).toBe(400);
  });

  it('gets the lesson sealed again when the child’s settings change', async () => {
    const visitor = await ready();
    const tablet = await pair(visitor);
    const { packageId } = (await (await visitor.post('/family/sent', { lessonId: 'papi' })).json()) as { packageId: string };
    await visitor.put('/family/child', { child: { ...yannis, writingMode: 'keyboard' } });
    const received = ((await (await tablet.get('/device/lesson')).json()) as { package: LessonPackage }).package;
    expect(received.child.writingMode).toBe('keyboard');
    expect(received.id).not.toBe(packageId);
    expect(readLessonPackage(received)).not.toBeNull();
  });

  it('sees only its own family’s lesson', async () => {
    const first = await ready();
    const second = await ready();
    await second.put('/family/child', { child: { ...yannis, name: { nominative: 'Μαρία' } } });
    const tablet = await pair(first);
    await second.post('/family/sent', { lessonId: 'papi' });
    expect((await tablet.get('/device/lesson')).status).toBe(204);
  });

  it('is nobody without its token, and nobody again once the guardian removes it', async () => {
    const visitor = await ready();
    const tablet = await pair(visitor);
    await visitor.post('/family/sent', { lessonId: 'papi' });
    expect((await server.visitor().get('/device/lesson')).status).toBe(401);
    const stranger = server.visitor();
    stranger.holdToken('x'.repeat(43));
    expect((await stranger.get('/device/lesson')).status).toBe(401);

    const [device] = (await family(visitor)).devices;
    // Another family's guardian cannot remove it.
    expect((await (await guardian()).delete(`/family/devices/${device?.id}`)).status).toBe(404);
    expect((await tablet.get('/device/lesson')).status).toBe(200);
    expect((await visitor.delete(`/family/devices/${device?.id}`)).status).toBe(204);
    const gone = await tablet.get('/device/lesson');
    expect([gone.status, await gone.json()]).toEqual([401, { error: 'revoked' }]);
    expect((await visitor.delete('/family/devices/not-an-id')).status).toBe(404);
  });
});

describe('leaving', () => {
  it('a guardian can take everything the family holds, as one file, with no token or hash in it', async () => {
    const visitor = await ready();
    await pair(visitor);
    await visitor.put('/family/interest', { interest: 'τα τρένα' });
    await visitor.post('/family/sent', { lessonId: 'papi' });
    const response = await visitor.get('/family/export');
    expect(response.headers.get('content-disposition')).toBe('attachment; filename="mikres-gefyres.json"');
    const file = (await response.json()) as Record<string, unknown>;
    expect(Object.keys(file).sort()).toEqual(['child', 'currentLesson', 'exportedAt', 'guardians', 'interest', 'pictures', 'preparations', 'sent', 'tablets', 'voice']);
    expect(file).toMatchObject({ guardians: [{ email: expect.stringMatching(/^guardian\d+@example\.gr$/) as string }], interest: 'τα τρένα', currentLesson: 'papi', child: { name: { nominative: 'Γιάννης' } }, sent: { lesson: { id: 'papi' } } });
    expect(file.tablets).toEqual([{ pairedAt: expect.any(String) as string }]);
    expect(JSON.stringify(file)).not.toMatch(/tokenHash|codeHash|[0-9a-f]{64}/);
  });

  it('a guardian can delete the family: every row goes, the session ends, and its tablets are nobody', async () => {
    const other = await ready();
    const visitor = await ready();
    const tablet = await pair(visitor);
    await visitor.post('/family/sent', { lessonId: 'papi' });
    const email = ((await (await visitor.get('/auth/me')).json()) as { email: string }).email;
    const [mine] = (await server.db.select().from(guardians)).filter((row) => row.email === email);
    const familyId = mine?.familyId ?? '';
    const rowsOf = async () => {
      const tables = [await server.db.select().from(families), await server.db.select().from(children), await server.db.select().from(preparations), await server.db.select().from(sentLessons), await server.db.select().from(devices), await server.db.select().from(guardians)];
      return tables.map((rows) => rows.filter((row) => ('familyId' in row ? row.familyId : row.id) === familyId).length);
    };
    expect(await rowsOf()).toEqual([1, 1, 1, 1, 1, 1]);
    const sessionsBefore = (await server.db.select().from(sessions)).length;

    const response = await visitor.delete('/family');
    expect(response.status).toBe(204);
    expect(await rowsOf()).toEqual([0, 0, 0, 0, 0, 0]);
    expect((await server.db.select().from(sessions)).length).toBe(sessionsBefore - 1);
    expect(visitor.hasCookie()).toBe(false);
    expect((await tablet.get('/device/lesson')).status).toBe(401);
    // The other family is untouched.
    expect((await family(other)).child?.name.nominative).toBe('Γιάννης');
    // The address is free again: signing in makes a new, empty family.
    const again = await server.visitor().signIn(email);
    expect(await again.json()).toEqual({ email, isNew: true });
  });
});
