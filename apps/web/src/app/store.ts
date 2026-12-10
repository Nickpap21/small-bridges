import { sanitizeChildSettings, sanitizeInterest, type ChildSettings, type LessonPackage, type Preparation } from '@small-bridges/domain';
import type { Answer, Api } from '../api/client';
import { findLesson } from '../content/bundled';
import type { Recording } from '../lesson-play/recorder';
import {
  NO_MEMBERSHIP,
  emptyDevice,
  forgetOldRecordings,
  forgetRecording,
  keepPreparation,
  keepRecording,
  readMembership,
  readRecording,
  readRun,
  replacePreparations,
  storePackage,
  writeChild,
  writeCurrent,
  writeInterest,
  writeMembership,
  writeRun,
  type Membership,
  type TabletDb,
} from '../storage/tablet';
import { fetchLesson, pushAll, pushPreparation, readFamily, readGenerated, readOwnKey, readPictures, syncFamily, withFamily, type FamilyWork, type Pictures } from './account';
import { choosePicture, lessonToOpen, openDevice, resealed, startingDevice, type Device } from './device';

/** Everything the app knows on this device at one moment. It is replaced, never changed in place. */
export interface Known extends Device {
  membership: Membership;
}

/** What asking the server brought: a lesson (by its word), nothing yet, no connection, or the news that this tablet was removed. */
export type Received = { state: 'lesson'; word: string } | { state: 'none' } | { state: 'offline' } | { state: 'revoked' };

/** How long opening the app waits for the server before going on with what the device holds. */
const PATIENCE_MS = 2500;

/** Storage can fail (a full disk, a private window). The lesson must still run; it just will not be remembered. */
function quietly(work: Promise<unknown>): void {
  work.catch((error: unknown) => console.error(error));
}

/** Puts a lesson that arrived on the device, with the child's settings it was sealed for. */
async function receive(db: TabletDb, api: Api, known: Known, pkg: LessonPackage, token: string): Promise<Known> {
  await Promise.all([storePackage(db, pkg), writeCurrent(db, pkg.lesson.id), writeChild(db, pkg.child), writeMembership(db, { holds: pkg.id })]);
  // So the guardian's phone can show that the lesson is on the tablet. Nothing depends on it arriving.
  void api.deviceHolds(token, pkg.id);
  return { ...known, child: pkg.child, lesson: pkg, membership: { ...known.membership, holds: pkg.id } };
}

/** A paired tablet asks for its lesson. A tablet that was removed is emptied. */
async function askForLesson(db: TabletDb, api: Api, known: Known): Promise<{ known: Known; received: Received }> {
  const { membership } = known;
  if (!membership.link) return { known, received: { state: 'none' } };
  const fetched = await fetchLesson(api, membership.link);
  if (fetched.state === 'revoked') {
    // Whatever the family put here goes. A guardian's own work stays only if they are signed in on this device.
    await emptyDevice(db, membership.account === null);
    return { known: { ...(await openDevice(db)), membership: await readMembership(db) }, received: fetched };
  }
  if (fetched.state !== 'lesson') return { known, received: fetched };
  const received: Received = { state: 'lesson', word: fetched.package.lesson.word };
  if (fetched.package.id === membership.holds) return { known, received };
  return { known: await receive(db, api, known, fetched.package, membership.link), received };
}

/** Keeps the family's work on the device in place of the device's own. */
async function adopt(db: TabletDb, known: Known, family: FamilyWork): Promise<Known> {
  const next = withFamily(known, family);
  await Promise.all([
    writeChild(db, next.child),
    writeInterest(db, next.interest),
    replacePreparations(db, Object.values(next.preparations)),
    storePackage(db, next.lesson),
    writeMembership(db, { unsent: false }),
  ]);
  return { ...next, membership: { ...known.membership, unsent: false } };
}

/** A signed-in device brings itself and the family's work together. `still` says whether anyone is still waiting for the answer. */
async function askForFamily(db: TabletDb, api: Api, known: Known, still: () => boolean): Promise<Known> {
  const { membership } = known;
  if (!membership.account) return known;
  const synced = await syncFamily(api, known, membership.unsent);
  if (synced.state === 'offline' || !still()) return known;
  if (synced.state === 'signed-out') {
    // The session ended. The device keeps what it holds, and what was not sent goes with the next sign-in.
    await writeMembership(db, { account: null });
    return { ...known, membership: { ...membership, account: null } };
  }
  return adopt(db, known, synced.family);
}

/**
 * Reads the device and, if it belongs to a family's account, asks the server
 * once. A device with no account and no pairing never talks to the server.
 * One that has either asks here, before anything is shown: a lesson is never
 * replaced under a child who is already in it. An answer that comes too late
 * is kept on the device for the next time the app opens.
 */
export async function openStore(db: TabletDb, api: Api, online: boolean, patience = PATIENCE_MS): Promise<DeviceStore> {
  // Recordings of a child's voice are not kept longer than they are needed.
  await forgetOldRecordings(db, Date.now()).catch((error: unknown) => console.error(error));
  let known: Known = { ...(await openDevice(db)), membership: await readMembership(db) };

  const { account, link } = known.membership;
  if ((account || link) && online) {
    let waiting = true;
    const asked = (async () => {
      const first = (await askForLesson(db, api, known)).known;
      return askForFamily(db, api, first, () => waiting);
    })().catch((error: unknown) => {
      console.error(error);
      return null;
    });
    const enough = new Promise<null>((resolve) => setTimeout(() => resolve(null), patience));
    known = (await Promise.race([asked, enough])) ?? known;
    waiting = false;
  }
  return new DeviceStore(db, api, known);
}

/** The app with nothing it can remember: storage could not be opened. Everything works until the page closes. */
export function storeWithoutStorage(api: Api): DeviceStore {
  return new DeviceStore(null, api, { ...startingDevice(), membership: NO_MEMBERSHIP });
}

/**
 * The one place the app's state on this device changes. The child's side
 * reads a sealed lesson from it; the guardian's side works on preparations;
 * with an account, what the guardian does is also sent to the server, one
 * thing after another in the order it was done.
 */
export class DeviceStore {
  private known: Known;
  private readonly listeners = new Set<() => void>();
  private sending: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly db: TabletDb | null,
    private readonly api: Api,
    known: Known,
  ) {
    this.known = known;
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly snapshot = (): Known => this.known;

  private set(known: Known): void {
    this.known = known;
    for (const listener of this.listeners) listener();
  }

  private remember(change: Partial<Membership>): void {
    this.set({ ...this.known, membership: { ...this.known.membership, ...change } });
    if (this.db) quietly(writeMembership(this.db, change));
  }

  private toAccount(work: () => Promise<Answer<unknown>>): void {
    if (!this.known.membership.account) return;
    this.sending = this.sending.then(async () => {
      const answer = await work();
      // Not arrived: it is sent again, with everything else, the next time there is a connection.
      if (!answer.ok) this.remember(answer.error === 'signed-out' ? { account: null, unsent: true } : { unsent: true });
    });
  }

  private signedOut<T>(answer: Answer<T>): Answer<T> {
    if (!answer.ok && answer.error === 'signed-out') this.remember({ account: null });
    return answer;
  }

  // The child's side

  /** Changes the child's settings and puts the lesson on the device again with them. */
  readonly changeChild = (change: Partial<ChildSettings>): void => {
    const child = sanitizeChildSettings({ ...this.known.child, ...change });
    if (!child) return;
    const again = resealed(this.known.lesson, child);
    this.set({ ...this.known, child, lesson: again });
    if (this.db) quietly(Promise.all([writeChild(this.db, child), storePackage(this.db, again)]));
    this.toAccount(() => this.api.keepChild(child));
  };

  readonly loadRun = (): Promise<unknown> => (this.db ? readRun(this.db, this.known.lesson).catch(() => null) : Promise.resolve(null));

  readonly saveRun = (snapshot: unknown): void => {
    if (this.db) quietly(writeRun(this.db, this.known.lesson, snapshot));
  };

  readonly loadRecording = (): Promise<Recording | null> => (this.db ? readRecording(this.db, this.known.lesson.lesson.id).catch(() => null) : Promise.resolve(null));

  readonly keepRecording = (recording: Recording): Promise<void> =>
    this.db ? keepRecording(this.db, this.known.lesson.lesson.id, recording, Date.now()) : Promise.reject(new Error('no storage'));

  readonly forgetRecording = (): Promise<void> => (this.db ? forgetRecording(this.db, this.known.lesson.lesson.id) : Promise.resolve());

  // The guardian's side

  private hold(preparation: Preparation, interest: string): void {
    this.set({ ...this.known, interest, preparations: { ...this.known.preparations, [preparation.lessonId]: preparation } });
    if (this.db) quietly(Promise.all([keepPreparation(this.db, preparation), writeInterest(this.db, interest)]));
  }

  /** Keeps the guardian's work on a lesson: new words, or an approval. */
  readonly keep = (preparation: Preparation, interest = this.known.interest): void => {
    const changed = interest !== this.known.interest;
    this.hold(preparation, interest);
    if (changed) this.toAccount(() => this.api.keepInterest(interest));
    this.toAccount(() => pushPreparation(this.api, preparation));
  };

  /** Chooses what the picture of a lesson is about. False when there is no picture about that. */
  readonly choose = (lessonId: string, interest: string): boolean => {
    const preparation = choosePicture(this.known, lessonId, interest);
    if (preparation) this.keep(preparation, interest);
    return preparation !== null;
  };

  /**
   * Asks for a picture about what the child loves, in the guardian's own
   * words. Only a family's account can ask, and only after everything done
   * here before has arrived, so that nothing older lands on top of the
   * answer. The picture is the account's already; this device keeps its copy,
   * unapproved, and sends nothing back.
   */
  readonly generate = async (lessonId: string, about: string, signal?: AbortSignal): Promise<Answer<Preparation>> => {
    const interest = sanitizeInterest(about);
    if (!interest || !findLesson(lessonId)) return { ok: false, error: 'bad-interest' };
    if (!this.known.membership.account) return { ok: false, error: 'signed-out' };
    if (signal?.aborted) return { ok: false, error: 'stopped' };
    if (!(await this.catchUp())) return { ok: false, error: this.known.membership.account ? 'offline' : 'signed-out' };
    const answer = this.signedOut(await this.api.generate(lessonId, interest, signal));
    if (!answer.ok) return answer;
    const preparation = readGenerated(lessonId, (answer.value as { preparation?: unknown } | null)?.preparation);
    if (!preparation) return { ok: false, error: 'unreadable' };
    this.hold(preparation, interest);
    return { ok: true, value: preparation };
  };

  /** Puts a prepared lesson on this device for the child. False when its picture is not approved. */
  readonly openHere = (lessonId: string): boolean => {
    const lesson = lessonToOpen(this.known, lessonId);
    if (!lesson) return false;
    this.set({ ...this.known, lesson });
    if (this.db) quietly(Promise.all([storePackage(this.db, lesson), writeCurrent(this.db, lessonId)]));
    return true;
  };

  // The family's account

  readonly askCode = (email: string): Promise<Answer<unknown>> => this.api.askCode(email);

  /**
   * Signs in with the code from the mail, and brings this device and the
   * family's work together before anyone is told it is done: the page shows
   * "signed in" only once the family holds what it should.
   */
  readonly signIn = async (email: string, code: string): Promise<Answer<unknown>> => {
    const answer = await this.api.signIn(email, code);
    if (!answer.ok) return answer;
    const said = (answer.value as { email?: unknown } | null)?.email;
    const account = typeof said === 'string' ? said : email;
    const signedIn = (): Known => ({ ...this.known, membership: { ...this.known.membership, account } });
    if (!this.db) {
      this.set(signedIn());
      return answer;
    }
    await writeMembership(this.db, { account });
    const together = await askForFamily(this.db, this.api, signedIn(), () => true).catch((error: unknown) => {
      console.error(error);
      return null;
    });
    this.set(together ?? signedIn());
    return answer;
  };

  /** Ends the session. What is on this device stays on it. */
  readonly signOut = async (): Promise<void> => {
    await this.sending;
    await this.api.signOut();
    this.remember({ account: null, unsent: false });
  };

  /** Sends what did not arrive earlier. True when the account holds everything this device does. */
  readonly catchUp = async (): Promise<boolean> => {
    await this.sending;
    const { account, unsent } = this.known.membership;
    if (!account) return false;
    if (!unsent) return true;
    const pushed = this.signedOut(await pushAll(this.api, this.known));
    if (pushed.ok) this.remember({ unsent: false });
    return pushed.ok;
  };

  /** The family's work as the server holds it now: its tablets and the lesson that was sent. */
  readonly look = async (): Promise<Answer<FamilyWork>> => {
    const answer = this.signedOut(await this.api.family());
    if (!answer.ok) return answer;
    const family = readFamily(answer.value);
    return family ? { ok: true, value: family } : { ok: false, error: 'offline' };
  };

  readonly addTablet = async (code: string): Promise<Answer<unknown>> => this.signedOut(await this.api.addTablet(code));

  readonly removeTablet = async (id: string): Promise<Answer<unknown>> => this.signedOut(await this.api.removeTablet(id));

  /** Sends a prepared lesson to the family's tablets, after everything it depends on has arrived. */
  readonly send = async (lessonId: string): Promise<Answer<unknown>> => {
    if (!(await this.catchUp())) return { ok: false, error: this.known.membership.account ? 'offline' : 'signed-out' };
    return this.signedOut(await this.api.send(lessonId));
  };

  /** How pictures in the guardian's own words stand for this family: how many are left, and whose key makes them. */
  readonly pictures = async (): Promise<Answer<Pictures>> => {
    const answer = this.signedOut(await this.api.pictures());
    if (!answer.ok) return answer;
    const pictures = readPictures(answer.value);
    return pictures ? { ok: true, value: pictures } : { ok: false, error: 'offline' };
  };

  /** Gives the family's own key to the server. It is not kept on this device, and the server never gives it back. */
  readonly keepKey = async (provider: string, key: string): Promise<Answer<Pictures['ownKey']>> => {
    const answer = this.signedOut(await this.api.keepKey(provider, key));
    return answer.ok ? { ok: true, value: readOwnKey((answer.value as { ownKey?: unknown } | null)?.ownKey) } : answer;
  };

  readonly forgetKey = async (): Promise<Answer<unknown>> => this.signedOut(await this.api.forgetKey());

  /** Deletes the family and everything it holds on the server, and signs out. */
  readonly forgetFamily = async (): Promise<Answer<unknown>> => {
    await this.sending;
    const answer = this.signedOut(await this.api.forgetFamily());
    if (answer.ok) this.remember({ account: null, unsent: false });
    return answer;
  };

  // This device as a paired tablet

  /** Asks now whether a newer lesson was sent. */
  readonly ask = async (): Promise<Received> => {
    if (!this.db) return { state: 'offline' };
    const { known, received } = await askForLesson(this.db, this.api, this.known);
    this.set(known);
    return received;
  };

  /** Keeps the token a pairing gave, and takes the lesson that was sent, if any. */
  readonly pair = async (token: string): Promise<Received> => {
    if (!this.db) return { state: 'offline' };
    await writeMembership(this.db, { link: token, holds: null });
    this.set({ ...this.known, membership: { ...this.known.membership, link: token, holds: null } });
    return this.ask();
  };

  /** Empties this device completely. It starts again as new. */
  readonly empty = async (): Promise<void> => {
    if (!this.db) return;
    await this.sending;
    await emptyDevice(this.db, true);
    this.set({ ...(await openDevice(this.db)), membership: NO_MEMBERSHIP });
  };
}
