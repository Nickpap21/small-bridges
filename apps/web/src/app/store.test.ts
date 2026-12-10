import 'fake-indexeddb/auto';
import { approvePreparation, buildLessonPackage, type LessonPackage } from '@small-bridges/domain';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Answer, Api } from '../api/client';
import { defaultChild, findLesson, pictureAbout } from '../content/bundled';
import { TabletDb, readMembership, readPackage, writeMembership } from '../storage/tablet';
import { openStore } from './store';

const NOW = '2026-12-10T09:00:00Z';
const ok = (value: unknown = null): Answer<unknown> => ({ ok: true, value });
const no = (error: string): Answer<unknown> => ({ ok: false, error });

/** The lesson «πίτα» as a server would seal it for this child. */
function sealed(child = defaultChild): LessonPackage {
  const entry = findLesson('pita');
  const picture = entry && pictureAbout('pita', 'το δελτίο καιρού');
  if (!entry || !picture) throw new Error('the app ships «πίτα» with a picture about the weather report');
  const built = buildLessonPackage({ row: entry.row, book: entry.bookTitle, object: entry.object, draft: picture.draft, approval: approvePreparation({ lessonId: 'pita', draft: picture.draft, approval: null }, NOW).approval, child });
  if (!built.ok) throw new Error('the lesson could not be sealed');
  return built.package;
}

/** A server that answers what the test tells it to, and notes what it was asked. */
function server() {
  const asked: string[] = [];
  const answers: Record<string, Answer<unknown> | Promise<Answer<unknown>>> = {};
  const api = new Proxy(
    {},
    {
      get:
        (_target, name: string) =>
        (...args: unknown[]) => {
          asked.push(name);
          const answer = answers[name] ?? (name === 'family' ? ok({ child: defaultChild, interest: null, preparations: [], sent: null, devices: [] }) : ok({ preparation: { approval: null }, email: args[0] }));
          return Promise.resolve(answer);
        },
    },
  ) as Api;
  return { api, asked, answers };
}

let db: TabletDb;
let n = 0;
beforeEach(() => {
  db = new TabletDb(`store-${++n}`);
});

describe('a device with no account and no pairing', () => {
  it('never talks to the server', async () => {
    const { api, asked } = server();
    const store = await openStore(db, api, true);
    store.changeChild({ sound: 'low' });
    store.choose('papi', 'τα τρένα');
    expect(store.openHere('papi')).toBe(false);
    await store.catchUp();
    expect(asked).toEqual([]);
  });
});

describe('a device where a guardian signed in', () => {
  it('sends each change to the account, in the order it was made', async () => {
    const { api, asked } = server();
    const store = await openStore(db, api, true);
    await store.signIn('maria@example.gr', '123456');
    expect(store.snapshot().membership.account).toBe('maria@example.gr');
    asked.length = 0;
    store.changeChild({ sound: 'low' });
    store.choose('papi', 'τα τρένα');
    expect(await store.catchUp()).toBe(true);
    expect(asked).toEqual(['keepChild', 'keepInterest', 'keepDraft']);
  });

  it('is not shown as signed in before the family holds what it should', async () => {
    const { api, asked, answers } = server();
    // A new family: nothing on the server yet, so the device's work goes up first.
    let arrive: (answer: Answer<unknown>) => void = () => undefined;
    answers.family = ok({ child: null, interest: null, preparations: [], sent: null, devices: [] });
    answers.keepChild = new Promise((resolve) => {
      arrive = resolve;
    });
    const store = await openStore(db, api, true);
    const signing = store.signIn('maria@example.gr', '123456');
    await expect.poll(() => asked).toContain('keepChild');
    expect(store.snapshot().membership.account).toBeNull();
    arrive(ok());
    await signing;
    expect(store.snapshot().membership.account).toBe('maria@example.gr');
    expect(asked.at(-1)).toBe('family');
  });

  it('keeps working with no connection, remembers that changes did not arrive, and sends everything when it can', async () => {
    const { api, asked, answers } = server();
    const store = await openStore(db, api, true);
    await store.signIn('maria@example.gr', '123456');
    answers.keepChild = no('offline');
    store.changeChild({ sound: 'low' });
    expect(await store.catchUp()).toBe(false);
    expect(store.snapshot().child.sound).toBe('low');
    expect((await readMembership(db)).unsent).toBe(true);
    // Sending a lesson waits for what it depends on, and says so when it cannot arrive.
    expect(await store.send('papi')).toEqual(no('offline'));
    expect(asked).not.toContain('send');

    delete answers.keepChild;
    asked.length = 0;
    expect(await store.send('papi')).toMatchObject({ ok: true });
    expect(asked.slice(0, 2)).toEqual(['keepChild', 'keepInterest']);
    expect(asked.at(-1)).toBe('send');
    expect((await readMembership(db)).unsent).toBe(false);
  });

  it('is signed out here when the server says the session is over, and keeps what it holds', async () => {
    const { api, answers } = server();
    const store = await openStore(db, api, true);
    await store.signIn('maria@example.gr', '123456');
    answers.family = no('signed-out');
    expect(await store.look()).toEqual(no('signed-out'));
    expect(store.snapshot().membership.account).toBeNull();
    expect(store.snapshot().child).toEqual(defaultChild);
  });

  it('opens with what the device holds when the server takes too long', async () => {
    const { api, answers } = server();
    await writeMembership(db, { account: 'maria@example.gr' });
    answers.family = new Promise(() => undefined);
    const store = await openStore(db, api, true, 20);
    expect(store.snapshot().child).toEqual(defaultChild);
  });

  it('does not ask at all when the device says there is no connection', async () => {
    const { api, asked } = server();
    await writeMembership(db, { account: 'maria@example.gr', link: 'token' });
    await openStore(db, api, false);
    expect(asked).toEqual([]);
  });
});

/** A picture as the server answers with it after asking a model: the lesson's own, about something nobody shipped a picture for. */
function generated(interest = 'τα ηφαίστεια') {
  const picture = pictureAbout('papi', 'τα τρένα');
  if (!picture) throw new Error('the app ships «παπί» with a picture about trains');
  return { lessonId: 'papi', draft: { ...picture.draft, interest }, approval: null };
}

describe('asking for a picture in the guardian’s own words', () => {
  it('needs an account: a device without one does not ask', async () => {
    const { api, asked } = server();
    const store = await openStore(db, api, true);
    expect(await store.generate('papi', 'τα ηφαίστεια')).toEqual(no('signed-out'));
    expect(asked).toEqual([]);
  });

  it('asks after everything done before has been sent, keeps the picture here unapproved, and does not send it back', async () => {
    const { api, asked, answers } = server();
    const store = await openStore(db, api, true);
    await store.signIn('maria@example.gr', '123456');
    asked.length = 0;
    store.choose('papi', 'τα τρένα');
    answers.generate = ok({ preparation: generated(), left: 2 });
    const answer = await store.generate('papi', '  τα   ηφαίστεια ');
    expect(answer).toMatchObject({ ok: true, value: { lessonId: 'papi', approval: null } });
    expect(asked).toEqual(['keepInterest', 'keepDraft', 'generate']);
    expect(store.snapshot().preparations.papi?.draft.interest).toBe('τα ηφαίστεια');
    expect(store.snapshot().interest).toBe('τα ηφαίστεια');
    expect(await store.catchUp()).toBe(true);
    expect(asked.at(-1)).toBe('generate');

    // It is on the device, not only on the page.
    const again = await openStore(db, api, false);
    expect(again.snapshot().preparations.papi?.draft.interest).toBe('τα ηφαίστεια');
    expect(again.snapshot().interest).toBe('τα ηφαίστεια');
  });

  it('takes no approval from the answer: a guardian approves here', async () => {
    const { api, answers } = server();
    const store = await openStore(db, api, true);
    await store.signIn('maria@example.gr', '123456');
    const picture = generated();
    answers.generate = ok({ preparation: approvePreparation(picture, NOW) });
    await store.generate('papi', 'τα ηφαίστεια');
    expect(store.snapshot().preparations.papi?.approval).toBeNull();
    expect(store.openHere('papi')).toBe(false);
  });

  it('keeps what it had when the answer is not a picture of this lesson', async () => {
    const { api, answers } = server();
    const store = await openStore(db, api, true);
    await store.signIn('maria@example.gr', '123456');
    const before = store.snapshot();
    for (const preparation of [null, 'a picture', { ...generated(), lessonId: 'pita' }, { ...generated(), draft: { ...generated().draft, sentence: 'Ένα τρένο.' } }]) {
      answers.generate = ok({ preparation });
      expect(await store.generate('papi', 'τα ηφαίστεια')).toEqual(no('unreadable'));
    }
    expect(store.snapshot().preparations).toEqual(before.preparations);
    expect(store.snapshot().interest).toBe(before.interest);
  });

  it('does not ask with words that are no interest, or for a lesson it does not know', async () => {
    const { api, asked } = server();
    const store = await openStore(db, api, true);
    await store.signIn('maria@example.gr', '123456');
    asked.length = 0;
    expect(await store.generate('papi', ' <> ')).toEqual(no('bad-interest'));
    expect(await store.generate('nothing', 'τα ηφαίστεια')).toEqual(no('bad-interest'));
    expect(asked).toEqual([]);
  });

  it('says why not, with what the server added, and changes nothing', async () => {
    const { api, answers } = server();
    const store = await openStore(db, api, true);
    await store.signIn('maria@example.gr', '123456');
    const before = store.snapshot().preparations;
    answers.generate = { ok: false, error: 'allowance', more: { error: 'allowance', nextAt: 1 } };
    expect(await store.generate('papi', 'τα ηφαίστεια')).toEqual({ ok: false, error: 'allowance', more: { error: 'allowance', nextAt: 1 } });
    expect(store.snapshot().preparations).toEqual(before);
  });

  it('does not ask while earlier changes cannot arrive', async () => {
    const { api, asked, answers } = server();
    const store = await openStore(db, api, true);
    await store.signIn('maria@example.gr', '123456');
    answers.keepChild = no('offline');
    store.changeChild({ sound: 'low' });
    expect(await store.generate('papi', 'τα ηφαίστεια')).toEqual(no('offline'));
    expect(asked).not.toContain('generate');
  });

  it('is signed out here when the session ended meanwhile', async () => {
    const { api, answers } = server();
    const store = await openStore(db, api, true);
    await store.signIn('maria@example.gr', '123456');
    answers.generate = no('signed-out');
    expect(await store.generate('papi', 'τα ηφαίστεια')).toEqual(no('signed-out'));
    expect(store.snapshot().membership.account).toBeNull();
  });

  it('passes on the wish to stop, and does not ask at all once it was stopped', async () => {
    const { api, asked } = server();
    const store = await openStore(db, api, true);
    await store.signIn('maria@example.gr', '123456');
    asked.length = 0;
    const stop = new AbortController();
    stop.abort();
    expect(await store.generate('papi', 'τα ηφαίστεια', stop.signal)).toEqual(no('stopped'));
    expect(asked).toEqual([]);
  });
});

describe('the family’s own key for pictures', () => {
  it('reads how things stand, and shows no more of a key than the server does', async () => {
    const { api, answers } = server();
    const store = await openStore(db, api, true);
    await store.signIn('maria@example.gr', '123456');
    answers.pictures = ok({ ready: true, ownKey: { provider: 'anthropic', ending: 'wxyz', sealed: 'v1.a.b.c' }, providers: ['anthropic', 'openai', 'somewhere'], service: 'anthropic', cap: 20, left: 3, nextAt: null });
    expect(await store.pictures()).toEqual({ ok: true, value: { ready: true, ownKey: { provider: 'anthropic', ending: 'wxyz' }, service: 'anthropic', providers: ['anthropic', 'openai'], cap: 20, left: 3, nextAt: null } });
    answers.pictures = ok({ ready: 'yes' });
    expect(await store.pictures()).toEqual(no('offline'));
  });

  it('is signed out here when the session ended', async () => {
    const { api, answers } = server();
    const store = await openStore(db, api, true);
    await store.signIn('maria@example.gr', '123456');
    answers.keepKey = no('signed-out');
    expect(await store.keepKey('anthropic', 'sk-ant-0123456789abcdefghij')).toEqual(no('signed-out'));
    expect(store.snapshot().membership.account).toBeNull();
  });

  it('keeps no key on the device', async () => {
    const { api } = server();
    const store = await openStore(db, api, true);
    await store.signIn('maria@example.gr', '123456');
    await store.keepKey('anthropic', 'sk-ant-0123456789abcdefghij');
    const held = JSON.stringify([await db.settings.toArray(), store.snapshot()]);
    expect(held).not.toContain('sk-ant-0123456789abcdefghij');
  });
});

describe('a paired tablet', () => {
  it('takes the lesson that was sent, with the child it was sealed for, and says that it holds it', async () => {
    const { api, asked, answers } = server();
    const child = { ...defaultChild, sound: 'low' as const };
    const pkg = sealed(child);
    answers.deviceLesson = ok({ package: pkg });
    const store = await openStore(db, api, true);
    expect(await store.pair('token')).toEqual({ state: 'lesson', word: 'πίτα' });
    expect(store.snapshot().lesson).toEqual(pkg);
    expect(store.snapshot().child.sound).toBe('low');
    expect(asked).toEqual(['deviceLesson', 'deviceHolds']);

    // Opened again, it asks once and does not take the same lesson twice.
    asked.length = 0;
    const again = await openStore(db, api, true);
    expect(again.snapshot().lesson.id).toBe(pkg.id);
    expect(asked).toEqual(['deviceLesson']);
  });

  it('keeps the lesson it has when a newer one arrives too late, and opens the newer one next time', async () => {
    const { api, answers } = server();
    const store = await openStore(db, api, true);
    await store.pair('token');
    const before = store.snapshot().lesson;

    let arrive: (answer: Answer<unknown>) => void = () => undefined;
    answers.deviceLesson = new Promise((resolve) => {
      arrive = resolve;
    });
    const opened = await openStore(db, api, true, 20);
    expect(opened.snapshot().lesson.lesson.id).toBe(before.lesson.id);
    arrive(ok({ package: sealed() }));
    await expect.poll(async () => (await readPackage(db, 'pita'))?.id).toBe(sealed().id);
    // The child is not moved; the store that is open still shows the lesson it opened with.
    expect(opened.snapshot().lesson.lesson.id).toBe(before.lesson.id);
    answers.deviceLesson = ok({ package: sealed() });
    expect((await openStore(db, api, true)).snapshot().lesson.lesson.id).toBe('pita');
  });

  it('is emptied when the guardian removed it: the lesson, the child and the pairing go', async () => {
    const { api, answers } = server();
    answers.deviceLesson = ok({ package: sealed({ ...defaultChild, name: { ...defaultChild.name, nominative: 'Άννα', vocative: 'Άννα', genitive: 'Άννας', article: 'η' } }) });
    const store = await openStore(db, api, true);
    await store.pair('token');
    expect(store.snapshot().child.name.nominative).toBe('Άννα');

    answers.deviceLesson = no('revoked');
    const opened = await openStore(db, api, true);
    expect(opened.snapshot().membership.link).toBeNull();
    expect(opened.snapshot().child).toEqual(defaultChild);
    expect(await readPackage(db, 'pita')).toBeNull();
    expect(JSON.stringify(await db.settings.toArray())).not.toContain('Άννα');
  });

  it('takes nothing that is not a sealed lesson', async () => {
    const { api, answers } = server();
    answers.deviceLesson = ok({ package: { ...sealed(), approval: null } });
    const store = await openStore(db, api, true);
    const before = store.snapshot().lesson;
    expect(await store.pair('token')).toEqual({ state: 'none' });
    expect(store.snapshot().lesson).toEqual(before);
  });
});
