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
