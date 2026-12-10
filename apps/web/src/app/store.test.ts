import 'fake-indexeddb/auto';
import { approvePreparation, buildLessonPackage, readVoice, voiceItem, type LessonPackage, type VoiceClip, type VoiceItem } from '@small-bridges/domain';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Answer, Api } from '../api/client';
import { defaultChild, findLesson, pictureAbout } from '../content/bundled';
import type { Recording } from '../lesson-play/recorder';
import { TabletDb, readMembership, readPackage, readVoiceGone, readVoiceKept, writeMembership } from '../storage/tablet';
import { fingerprint } from './fingerprint';
import { openStore } from './store';

const NOW = '2026-12-10T09:00:00Z';
const ok = (value: unknown = null): Answer<unknown> => ({ ok: true, value });
const no = (error: string): Answer<unknown> => ({ ok: false, error });

/** The lesson «πίτα» as a server would seal it for this child. */
function sealed(child = defaultChild, voice: readonly VoiceClip[] = []): LessonPackage {
  const entry = findLesson('pita');
  const picture = entry && pictureAbout('pita', 'το δελτίο καιρού');
  if (!entry || !picture) throw new Error('the app ships «πίτα» with a picture about the weather report');
  const built = buildLessonPackage({ row: entry.row, book: entry.bookTitle, object: entry.object, draft: picture.draft, approval: approvePreparation({ lessonId: 'pita', draft: picture.draft, approval: null }, NOW).approval, child, voice });
  if (!built.ok) throw new Error('the lesson could not be sealed');
  return built.package;
}

/** A server that answers what the test tells it to, and notes what it was asked. */
function server() {
  const asked: string[] = [];
  /** The same, with what was sent along. */
  const calls: { name: string; args: unknown[] }[] = [];
  type Told = Answer<unknown> | Promise<Answer<unknown>>;
  const answers: Record<string, Told | ((...args: never[]) => Told)> = {};
  const api = new Proxy(
    {},
    {
      get:
        (_target, name: string) =>
        (...args: unknown[]) => {
          asked.push(name);
          calls.push({ name, args });
          const told = answers[name];
          const answer = (typeof told === 'function' ? told(...(args as never[])) : told) ?? (name === 'family' ? ok({ child: defaultChild, interest: null, preparations: [], sent: null, devices: [], voice: [] }) : ok({ preparation: { approval: null }, email: args[0] }));
          return Promise.resolve(answer);
        },
    },
  ) as Api;
  return { api, asked, calls, answers };
}

/** A recording as the phone's recorder hands it over. */
function recording(...bytes: number[]): Recording {
  const type = 'audio/webm;codecs=opus';
  return { sound: new Blob([new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, ...bytes])], { type }), type };
}
function item(kind: string, text: string): VoiceItem {
  const made = voiceItem(kind, text);
  if (!made) throw new Error('not something a guardian records');
  return made;
}
/** A clip as the family's account lists it, and the sound the server gives for it. */
async function clipOf(kind: string, text: string, ...bytes: number[]): Promise<{ clip: VoiceClip; sound: ArrayBuffer }> {
  const sound = await recording(...bytes).sound.arrayBuffer();
  const [clip] = readVoice([{ kind, text, clip: await fingerprint(sound), type: 'audio/webm', size: sound.byteLength }]);
  if (!clip) throw new Error('not a clip');
  return { clip, sound };
}
const familyWith = (voice: readonly VoiceClip[]) => ok({ child: defaultChild, interest: null, preparations: [], sent: null, devices: [], voice });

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

describe('the guardian’s recorded voice on a device with no account', () => {
  it('is kept on the device, named by the lesson on it, and never sent anywhere', async () => {
    const { api, asked } = server();
    const store = await openStore(db, api, true);
    expect(await store.recordVoice(item('letter', 'π'), recording(1, 2))).toBe(true);
    expect(await store.recordVoice(item('word', 'παπί'), recording(3))).toBe(true);
    const { voice, lesson } = store.snapshot();
    expect(voice.map(({ key, type, size }) => [key, type, size])).toEqual([
      ['letter:π', 'audio/webm', 6],
      ['word:παπί', 'audio/webm', 5],
    ]);
    expect(lesson.voice).toEqual(voice);
    expect([...(await store.lessonSounds()).keys()]).toEqual(['letter:π', 'word:παπί']);
    expect(asked).toEqual([]);
  });

  it('is still there, in the lesson, when the app opens again', async () => {
    const { api } = server();
    const first = await openStore(db, api, true);
    await first.recordVoice(item('syllable', 'πα'), recording(7));
    const before = first.snapshot().lesson;
    await expect.poll(async () => (await readPackage(db, 'papi'))?.id).toBe(before.id);

    const again = await openStore(db, api, true);
    expect(again.snapshot().voice.map(({ key }) => key)).toEqual(['syllable:πα']);
    expect(again.snapshot().lesson).toEqual(before);
    const sound = (await again.lessonSounds()).get('syllable:πα');
    expect(new Uint8Array((await sound?.arrayBuffer()) ?? new ArrayBuffer(0))).toEqual(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 7]));
  });

  it('a new recording takes the place of the old one, and a lesson that was on the device is sealed again', async () => {
    const store = await openStore(db, server().api, true);
    await store.recordVoice(item('letter', 'π'), recording(1));
    const first = store.snapshot();
    await store.recordVoice(item('letter', 'π'), recording(2));
    const second = store.snapshot();
    expect(second.voice).toHaveLength(1);
    expect(second.voice[0]?.clip).not.toBe(first.voice[0]?.clip);
    expect(second.lesson.id).not.toBe(first.lesson.id);
  });

  it('can be removed: the lesson no longer names it and its sound is gone', async () => {
    const store = await openStore(db, server().api, true);
    const plain = store.snapshot().lesson.id;
    await store.recordVoice(item('letter', 'π'), recording(1));
    const [clip] = store.snapshot().voice;
    await store.forgetVoice(item('letter', 'π'));
    expect(store.snapshot().voice).toEqual([]);
    expect(store.snapshot().lesson.id).toBe(plain);
    expect(clip && (await store.voiceSound(clip))).toBeNull();
    expect(await readVoiceKept(db)).toEqual([]);
    expect(await readVoiceGone(db)).toEqual([]);
  });

  it('does not keep what is not a recording this app can play, or one too long to be a clip', async () => {
    const store = await openStore(db, server().api, true);
    expect(await store.recordVoice(item('letter', 'π'), { sound: new Blob(['RIFF']), type: 'audio/wav' })).toBe(false);
    expect(await store.recordVoice(item('letter', 'π'), { sound: new Blob([]), type: 'audio/webm' })).toBe(false);
    expect(await store.recordVoice(item('letter', 'π'), { sound: new Blob([new Uint8Array(300 * 1024)]), type: 'audio/webm' })).toBe(false);
    expect(store.snapshot().voice).toEqual([]);
  });
});

describe('the guardian’s recorded voice with an account', () => {
  async function signedIn(serverSide = server()) {
    const store = await openStore(db, serverSide.api, true);
    await store.signIn('maria@example.gr', '123456');
    serverSide.asked.length = 0;
    serverSide.calls.length = 0;
    return { store, ...serverSide };
  }

  it('is sent to the account when it is recorded, once', async () => {
    const { store, asked, calls } = await signedIn();
    await store.recordVoice(item('letter', 'π'), recording(1));
    expect(await store.catchUp()).toBe(true);
    expect(asked).toEqual(['keepClip']);
    expect(calls[0]?.args.slice(0, 2)).toEqual(['letter', 'π']);
    expect(calls[0]?.args[3]).toBe('audio/webm');
    expect((await readVoiceKept(db)).map(({ sent }) => sent)).toEqual([true]);
    expect(await store.catchUp()).toBe(true);
    expect(asked).toEqual(['keepClip']);
  });

  it('waits on the device when it cannot be sent, and goes when there is a connection', async () => {
    const { store, asked, answers } = await signedIn();
    answers.keepClip = no('offline');
    await store.recordVoice(item('letter', 'π'), recording(1));
    expect(await store.catchUp()).toBe(false);
    expect((await readMembership(db)).unsent).toBe(true);
    expect(store.snapshot().lesson.voice).toHaveLength(1);

    delete answers.keepClip;
    asked.length = 0;
    expect(await store.catchUp()).toBe(true);
    expect(asked).toContain('keepClip');
    expect((await readVoiceKept(db)).map(({ sent }) => sent)).toEqual([true]);
    expect((await readMembership(db)).unsent).toBe(false);
  });

  it('stays a clip of this device when the account will never take it', async () => {
    const { store, asked, answers } = await signedIn();
    answers.keepClip = no('full');
    await store.recordVoice(item('letter', 'π'), recording(1));
    expect(await store.catchUp()).toBe(true);
    expect(store.snapshot().voice).toHaveLength(1);
    expect((await readMembership(db)).unsent).toBe(false);
    asked.length = 0;
    await store.catchUp();
    expect(asked).toEqual([]);
  });

  it('is removed from the account when it is removed here, also when that has to wait', async () => {
    const { store, asked, calls, answers } = await signedIn();
    await store.recordVoice(item('letter', 'ί'), recording(1));
    answers.forgetClip = no('offline');
    await store.forgetVoice(item('letter', 'ί'));
    expect(await store.catchUp()).toBe(false);
    expect(await readVoiceGone(db)).toEqual(['letter:ι']);

    delete answers.forgetClip;
    asked.length = 0;
    calls.length = 0;
    expect(await store.catchUp()).toBe(true);
    expect(calls.filter(({ name }) => name === 'forgetClip').map(({ args }) => args)).toEqual([['letter', 'ι']]);
    expect(await readVoiceGone(db)).toEqual([]);
  });

  it('a removal that is still waiting is overtaken by a new recording of the same thing', async () => {
    const { store, asked, answers } = await signedIn();
    await store.recordVoice(item('letter', 'π'), recording(1));
    answers.forgetClip = no('offline');
    await store.forgetVoice(item('letter', 'π'));
    await store.catchUp();
    await store.recordVoice(item('letter', 'π'), recording(2));
    delete answers.forgetClip;
    asked.length = 0;
    expect(await store.catchUp()).toBe(true);
    expect(asked).not.toContain('forgetClip');
    expect(store.snapshot().voice).toHaveLength(1);
  });

  it('signing in sends what was recorded here first, then takes the family’s clips with their sounds', async () => {
    const theirs = await clipOf('word', 'παπί', 9, 9);
    const side = server();
    side.answers.family = familyWith([theirs.clip]);
    side.answers.clip = (asked: string) => (asked === theirs.clip.clip ? ok(theirs.sound) : no('no-such-clip'));
    const store = await openStore(db, side.api, true);
    await store.recordVoice(item('letter', 'π'), recording(1));
    await store.signIn('maria@example.gr', '123456');
    expect(side.asked.indexOf('keepClip')).toBeGreaterThan(-1);
    expect(side.asked.indexOf('keepClip')).toBeLessThan(side.asked.indexOf('family'));
    // This pretend account never lists what it was sent, so the device's own clip then goes, like any clip the family no longer has.
    expect((await readVoiceKept(db)).map(({ clip, held }) => [clip.key, held])).toEqual([['word:παπί', true]]);
    expect(store.snapshot().lesson.voice).toEqual([theirs.clip]);
    const sound = (await store.lessonSounds()).get('word:παπί');
    expect(new Uint8Array((await sound?.arrayBuffer()) ?? new ArrayBuffer(0))).toEqual(new Uint8Array(theirs.sound));
  });

  it('keeps no sound that is not exactly the one the family’s list names, and no lesson names a clip without its sound', async () => {
    const theirs = await clipOf('word', 'παπί', 9, 9);
    const other = await clipOf('word', 'παπί', 1, 1);
    const side = server();
    side.answers.family = familyWith([theirs.clip]);
    side.answers.clip = ok(other.sound);
    const store = await openStore(db, side.api, true);
    await store.signIn('maria@example.gr', '123456');
    expect(store.snapshot().voice).toEqual([]);
    expect(store.snapshot().lesson.voice).toEqual([]);
    expect((await readVoiceKept(db)).map(({ clip, held }) => [clip.key, held])).toEqual([['word:παπί', false]]);

    // The next time the app opens with a connection, the sound is fetched.
    side.answers.clip = ok(theirs.sound);
    const again = await openStore(db, side.api, true);
    expect(again.snapshot().lesson.voice).toEqual([theirs.clip]);
  });

  it('drops a clip that was removed on another device', async () => {
    const side = server();
    const store = await openStore(db, side.api, true);
    await store.signIn('maria@example.gr', '123456');
    await store.recordVoice(item('letter', 'π'), recording(1));
    await store.catchUp();
    // The family's list no longer has it.
    const again = await openStore(db, side.api, true);
    expect(again.snapshot().voice).toEqual([]);
    expect(await readVoiceKept(db)).toEqual([]);
  });
});

describe('a paired tablet and the guardian’s voice', () => {
  it('fetches the sounds a lesson names before it takes the lesson', async () => {
    const word = await clipOf('word', 'πίτα', 4, 4);
    const side = server();
    const pkg = sealed(defaultChild, [word.clip]);
    side.answers.deviceLesson = ok({ package: pkg });
    side.answers.deviceClip = (_token: string, asked: string) => (asked === word.clip.clip ? ok(word.sound) : no('no-such-clip'));
    const store = await openStore(db, side.api, true);
    expect(await store.pair('token-of-this-tablet')).toEqual({ state: 'lesson', word: 'πίτα' });
    expect(side.calls.find(({ name }) => name === 'deviceClip')?.args).toEqual(['token-of-this-tablet', word.clip.clip]);
    expect(store.snapshot().lesson).toEqual(pkg);
    expect([...(await store.lessonSounds()).keys()]).toEqual(['word:πίτα']);
    // It opens with the same lesson and the same clips the next time, with no connection.
    const offline = await openStore(db, side.api, false);
    expect(offline.snapshot().lesson).toEqual(pkg);
  });

  it('keeps the lesson it has while a sound of the new one cannot be fetched, and takes the new one when it can', async () => {
    const word = await clipOf('word', 'πίτα', 4, 4);
    const side = server();
    const pkg = sealed(defaultChild, [word.clip]);
    side.answers.deviceLesson = ok({ package: pkg });
    side.answers.deviceClip = no('offline');
    const store = await openStore(db, side.api, true);
    expect(await store.pair('token-of-this-tablet')).toEqual({ state: 'offline' });
    expect(store.snapshot().lesson.lesson.id).toBe('papi');
    expect((await readMembership(db)).holds).toBeNull();
    expect(side.asked).not.toContain('deviceHolds');

    side.answers.deviceClip = ok(word.sound);
    expect(await store.ask()).toEqual({ state: 'lesson', word: 'πίτα' });
    expect(store.snapshot().lesson).toEqual(pkg);
  });

  it('does not keep a sound that is not the one the lesson names', async () => {
    const word = await clipOf('word', 'πίτα', 4, 4);
    const side = server();
    side.answers.deviceLesson = ok({ package: sealed(defaultChild, [word.clip]) });
    side.answers.deviceClip = ok(new Uint8Array([1, 2, 3, 4, 5, 6]).buffer);
    const store = await openStore(db, side.api, true);
    expect(await store.pair('token-of-this-tablet')).toEqual({ state: 'offline' });
    expect(await readVoiceKept(db)).toEqual([]);
  });

  it('lets go of the clips of a lesson it no longer holds', async () => {
    const word = await clipOf('word', 'πίτα', 4, 4);
    const side = server();
    side.answers.deviceLesson = ok({ package: sealed(defaultChild, [word.clip]) });
    side.answers.deviceClip = ok(word.sound);
    const store = await openStore(db, side.api, true);
    await store.pair('token-of-this-tablet');
    expect(await readVoiceKept(db)).toHaveLength(1);
    side.answers.deviceLesson = ok({ package: sealed({ ...defaultChild, sound: 'low' }, []) });
    await store.ask();
    expect(await readVoiceKept(db)).toEqual([]);
    expect(store.snapshot().lesson.voice).toEqual([]);
  });
});
