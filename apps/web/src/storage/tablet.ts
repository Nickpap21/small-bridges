import {
  contentHash,
  readLessonPackage,
  readPreparation,
  readVoiceClip,
  sanitizeChildSettings,
  sanitizeInterest,
  voiceItem,
  type ChildSettings,
  type DraftCheck,
  type LessonPackage,
  type Preparation,
  type VoiceClip,
} from '@small-bridges/domain';
import Dexie, { type Table } from 'dexie';
import type { Recording } from '../lesson-play/recorder';

/**
 * What this device keeps. For the child: their settings, the lessons that
 * were put on it, which of them opens, where the child is in each, and the
 * one recording of reading together per lesson. For the guardian: what the
 * child loves, the lessons being prepared, and their own recorded voice.
 * Everything is read back through the domain's validators; what does not
 * pass is treated as absent.
 *
 * Without an account nothing here leaves the device. There are no ids of
 * people, only the lesson's own id.
 */
interface SettingsRecord {
  key: 'child' | 'current' | 'interest' | 'account' | 'link' | 'holds' | 'unsent' | 'voiceGone';
  value: unknown;
}

interface PreparationRecord {
  lessonId: string;
  preparation: unknown;
}

interface PackageRecord {
  lessonId: string;
  package: unknown;
}

interface RunRecord {
  lessonId: string;
  /** The run fits only the lesson it was started on (see `runKey`). */
  key: string;
  snapshot: unknown;
}

interface RecordingRecord {
  lessonId: string;
  sound: Blob;
  type: string;
  /** When it was made, in milliseconds since 1970. Only used to delete it in time. */
  at: number;
}

/**
 * One clip of the guardian's voice (ADR 0017): which letter, syllable or
 * word it is of, and its sound. The sound is missing while the family holds
 * a clip that this device has not fetched yet.
 */
interface VoiceRecord {
  key: string;
  clip: unknown;
  sound?: Blob;
  /** True once the family's account holds exactly this clip. */
  sent: boolean;
}

export class TabletDb extends Dexie {
  settings!: Table<SettingsRecord, string>;
  packages!: Table<PackageRecord, string>;
  runs!: Table<RunRecord, string>;
  recordings!: Table<RecordingRecord, string>;
  preparations!: Table<PreparationRecord, string>;
  voice!: Table<VoiceRecord, string>;

  constructor(name = 'small-bridges') {
    super(name);
    this.version(1).stores({ settings: 'key', packages: 'lessonId', runs: 'lessonId' });
    this.version(2).stores({ recordings: 'lessonId' });
    this.version(3).stores({ preparations: 'lessonId' });
    this.version(4).stores({ voice: 'key' });
  }
}

/** Bump when the shape of a saved run changes; older runs are then started afresh. */
const RUN_SCHEMA = 2;

/**
 * What a saved place in a lesson depends on: the lesson itself, its picture,
 * the order of the stages and how the child writes. Changing the child's
 * mark or the sound level does not move them back to the start.
 */
export function runKey(pkg: LessonPackage): string {
  return contentHash({ schema: RUN_SCHEMA, row: pkg.row, draft: pkg.approval.draftHash, order: pkg.child.stageOrder, writing: pkg.child.writingMode });
}

export async function readChild(db: TabletDb): Promise<ChildSettings | null> {
  const record = await db.settings.get('child');
  return record ? sanitizeChildSettings(record.value) : null;
}

export async function writeChild(db: TabletDb, child: ChildSettings): Promise<void> {
  await db.settings.put({ key: 'child', value: child });
}

/** The lesson the child's side opens, by its id; null on a device nothing was put on yet. */
export async function readCurrent(db: TabletDb): Promise<string | null> {
  const record = await db.settings.get('current');
  return typeof record?.value === 'string' ? record.value : null;
}

export async function writeCurrent(db: TabletDb, lessonId: string): Promise<void> {
  await db.settings.put({ key: 'current', value: lessonId });
}

export async function readInterest(db: TabletDb): Promise<string | null> {
  const record = await db.settings.get('interest');
  return sanitizeInterest(record?.value);
}

export async function writeInterest(db: TabletDb, interest: string): Promise<void> {
  await db.settings.put({ key: 'interest', value: interest });
}

/**
 * What this device is to a family's account, if anything: the address of the
 * guardian who signed in here, the token of a tablet that was paired, and
 * whether the guardian's last changes have not reached the account yet.
 * A device with neither an address nor a token never talks to the server.
 */
export interface Membership {
  account: string | null;
  link: string | null;
  /** The id of the last lesson a paired tablet received, so the same one is not taken twice. */
  holds: string | null;
  unsent: boolean;
}

export const NO_MEMBERSHIP: Membership = { account: null, link: null, holds: null, unsent: false };

export async function readMembership(db: TabletDb): Promise<Membership> {
  const [account, link, holds, unsent] = await Promise.all((['account', 'link', 'holds', 'unsent'] as const).map((key) => db.settings.get(key)));
  const text = (value: unknown) => (typeof value === 'string' && value.length > 0 && value.length <= 320 ? value : null);
  return { account: text(account?.value), link: text(link?.value), holds: text(holds?.value), unsent: unsent?.value === true };
}

export async function writeMembership(db: TabletDb, change: Partial<Membership>): Promise<void> {
  await db.transaction('rw', db.settings, async () => {
    for (const key of ['account', 'link', 'holds', 'unsent'] as const) {
      const value = change[key];
      if (value === undefined) continue;
      if (value === null || value === false) await db.settings.delete(key);
      else await db.settings.put({ key, value });
    }
  });
}

/** Drops every guardian's preparation the device holds, when the family's own take their place. */
export async function replacePreparations(db: TabletDb, preparations: readonly Preparation[]): Promise<void> {
  await db.transaction('rw', db.preparations, async () => {
    await db.preparations.clear();
    await db.preparations.bulkPut(preparations.map((preparation) => ({ lessonId: preparation.lessonId, preparation })));
  });
}

/**
 * Empties the child's side of this device: the lessons on it, the child's
 * place in them, the recordings, the child's settings and the pairing. With
 * `everything`, the guardian's side goes too (their recorded voice with it)
 * and the device is as new.
 */
export async function emptyDevice(db: TabletDb, everything: boolean): Promise<void> {
  await db.transaction('rw', [db.settings, db.packages, db.runs, db.recordings, db.preparations, db.voice], async () => {
    await Promise.all([db.packages.clear(), db.runs.clear(), db.recordings.clear()]);
    if (everything) {
      await Promise.all([db.settings.clear(), db.preparations.clear(), db.voice.clear()]);
    } else {
      await db.settings.bulkDelete(['child', 'current', 'link', 'holds']);
    }
  });
}

/** Keeps the guardian's work on a lesson. There is one per lesson; a new one replaces the old. */
export async function keepPreparation(db: TabletDb, preparation: Preparation): Promise<void> {
  await db.preparations.put({ lessonId: preparation.lessonId, preparation });
}

export async function readKeptPreparation(db: TabletDb, check: DraftCheck): Promise<Preparation | null> {
  const record = await db.preparations.get(check.lessonId);
  return record ? readPreparation(record.preparation, check) : null;
}

/** Puts a lesson on the device. It replaces the one that was there for the same lesson. */
export async function storePackage(db: TabletDb, pkg: LessonPackage): Promise<void> {
  await db.packages.put({ lessonId: pkg.lesson.id, package: pkg });
}

export async function readPackage(db: TabletDb, lessonId: string): Promise<LessonPackage | null> {
  const record = await db.packages.get(lessonId);
  return record ? readLessonPackage(record.package) : null;
}

export async function writeRun(db: TabletDb, pkg: LessonPackage, snapshot: unknown): Promise<void> {
  await db.runs.put({ lessonId: pkg.lesson.id, key: runKey(pkg), snapshot });
}

/** The saved place in this lesson, or null when there is none or it belongs to a lesson that has since changed. */
export async function readRun(db: TabletDb, pkg: LessonPackage): Promise<unknown> {
  const record = await db.runs.get(pkg.lesson.id);
  return record && record.key === runKey(pkg) ? record.snapshot : null;
}

/** A recording of a child's voice is kept this long and no longer (ADR 0007). */
export const RECORDING_DAYS = 30;
const DAY = 24 * 60 * 60 * 1000;

/** Keeps the recording of this lesson. There is one per lesson; a new one replaces the old. */
export async function keepRecording(db: TabletDb, lessonId: string, recording: Recording, now: number): Promise<void> {
  await db.recordings.put({ lessonId, sound: recording.sound, type: recording.type, at: now });
}

export async function readRecording(db: TabletDb, lessonId: string): Promise<Recording | null> {
  const record = await db.recordings.get(lessonId);
  if (!record || !(record.sound instanceof Blob) || !record.type.startsWith('audio/')) return null;
  return { sound: record.sound, type: record.type };
}

export async function forgetRecording(db: TabletDb, lessonId: string): Promise<void> {
  await db.recordings.delete(lessonId);
}

/** Deletes recordings that have been kept long enough. Run every time the app opens. */
export async function forgetOldRecordings(db: TabletDb, now: number): Promise<void> {
  const limit = now - RECORDING_DAYS * DAY;
  await db.recordings.filter((record) => typeof record.at !== 'number' || record.at < limit || record.at > now + DAY).delete();
}

// The guardian's recorded voice

/** A clip as this device has it: whether its sound is here, and whether the account has it. */
export interface KeptClip {
  clip: VoiceClip;
  held: boolean;
  sent: boolean;
}

function readKept(record: VoiceRecord): KeptClip | null {
  const clip = readVoiceClip(record.clip);
  if (!clip || clip.key !== record.key) return null;
  return { clip, held: record.sound instanceof Blob && record.sound.size === clip.size, sent: record.sent === true };
}

/** Every clip this device knows of, in a fixed order. */
export async function readVoiceKept(db: TabletDb): Promise<KeptClip[]> {
  const kept = (await db.voice.toArray()).flatMap((record) => readKept(record) ?? []);
  return kept.sort((a, b) => (a.clip.key < b.clip.key ? -1 : 1));
}

/** Keeps a clip with its sound, in place of the one that was there for the same letter, syllable or word. */
export async function keepVoiceClip(db: TabletDb, clip: VoiceClip, sound: Blob, sent: boolean): Promise<void> {
  await db.voice.put({ key: clip.key, clip, sound, sent });
}

/** Notes a clip the family holds whose sound this device has not fetched yet. A sound already here for the same clip stays. */
export async function expectVoiceClip(db: TabletDb, clip: VoiceClip): Promise<void> {
  await db.transaction('rw', db.voice, async () => {
    const before = await db.voice.get(clip.key);
    const same = before !== undefined && readKept(before)?.clip.clip === clip.clip;
    await db.voice.put({ key: clip.key, clip, sent: true, ...(same && before.sound ? { sound: before.sound } : {}) });
  });
}

export async function markVoiceSent(db: TabletDb, clip: VoiceClip): Promise<void> {
  await db.voice.where('key').equals(clip.key).modify((record) => {
    // Only if it is still the same recording: a newer one has yet to be sent.
    if (readVoiceClip(record.clip)?.clip === clip.clip) record.sent = true;
  });
}

export async function forgetVoiceClip(db: TabletDb, key: string): Promise<void> {
  await db.voice.delete(key);
}

/** The sound of a clip, or null when this device does not hold exactly that recording. */
export async function readVoiceSound(db: TabletDb, clip: VoiceClip): Promise<Blob | null> {
  const record = await db.voice.get(clip.key);
  const kept = record && readKept(record);
  return record?.sound && kept?.held && kept.clip.clip === clip.clip ? record.sound : null;
}

/**
 * Clips that were removed here and whose removal has not reached the account
 * yet, by key. Kept so that the removal is sent when there is a connection.
 */
export async function readVoiceGone(db: TabletDb): Promise<string[]> {
  const value = (await db.settings.get('voiceGone'))?.value;
  return Array.isArray(value) ? value.filter((key): key is string => typeof key === 'string' && voiceKeyParts(key) !== null) : [];
}

export async function writeVoiceGone(db: TabletDb, keys: readonly string[]): Promise<void> {
  if (keys.length === 0) await db.settings.delete('voiceGone');
  else await db.settings.put({ key: 'voiceGone', value: [...new Set(keys)] });
}

/** The kind and the text a clip's key stands for, or null when it is not a key. */
export function voiceKeyParts(key: string): { kind: string; text: string } | null {
  const at = key.indexOf(':');
  const item = at < 0 ? null : voiceItem(key.slice(0, at), key.slice(at + 1));
  return item && item.key === key ? { kind: item.kind, text: item.text } : null;
}

/**
 * Asks the browser not to clear this site's storage when space runs low. The
 * answer may be no (it is the browser's decision); the app works either way.
 */
export async function keepStorage(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}
