import { readLessonPackage, readPreparation, sanitizeChildSettings, sanitizeInterest, type ChildSettings, type LessonPackage, type Preparation } from '@small-bridges/domain';
import type { Answer, Api } from '../api/client';
import { draftCheck, lessons } from '../content/bundled';
import { resealed, type Device } from './device';

/**
 * A device and a family's account. With an account, the guardian's work
 * lives on the server and this device keeps a copy to work on. The rules:
 *
 * - what the server holds wins, except that changes made here which have not
 *   reached it yet are sent first;
 * - a family that holds nothing yet takes what is on the device it was made on;
 * - an approval is never sent. The device asks the server to approve, as the
 *   signed-in guardian, a picture that a guardian approved here. A picture
 *   only the team checked arrives unapproved: with an account, a guardian of
 *   the family approves every picture before it is sent.
 */
export interface FamilyWork {
  child: ChildSettings | null;
  interest: string | null;
  preparations: Readonly<Record<string, Preparation>>;
  /** The lesson that was sent to the family's tablets, if any. */
  sent: { lessonId: string } | null;
  tablets: readonly { id: string; hasSent: boolean }[];
}

const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);

/** The server's answer, read like anything else that comes from outside: each part through its validator. */
export function readFamily(raw: unknown): FamilyWork | null {
  if (!isRecord(raw)) return null;
  const preparations: Record<string, Preparation> = {};
  const sentOnes = Array.isArray(raw.preparations) ? raw.preparations : [];
  for (const entry of lessons) {
    const mine = sentOnes.find((one) => isRecord(one) && one.lessonId === entry.lesson.id);
    const read = mine === undefined ? null : readPreparation(mine, draftCheck(entry));
    if (read) preparations[entry.lesson.id] = read;
  }
  const tablets = (Array.isArray(raw.devices) ? raw.devices : []).flatMap((device) => (isRecord(device) && typeof device.id === 'string' ? [{ id: device.id, hasSent: device.hasSent === true }] : []));
  const sent = isRecord(raw.sent) && typeof raw.sent.lessonId === 'string' ? { lessonId: raw.sent.lessonId } : null;
  return { child: sanitizeChildSettings(raw.child), interest: sanitizeInterest(raw.interest), preparations, sent, tablets };
}

type Work = Pick<Device, 'child' | 'interest' | 'preparations'>;

/** Sends one lesson's picture and words, and asks for the approval a guardian gave on this device. */
export async function pushPreparation(api: Api, preparation: Preparation): Promise<Answer<unknown>> {
  const kept = await api.keepDraft(preparation.lessonId, preparation.draft);
  if (!kept.ok || preparation.approval?.by !== 'guardian') return kept;
  const there = isRecord(kept.value) && isRecord(kept.value.preparation) ? kept.value.preparation.approval : null;
  return there ? kept : api.approve(preparation.lessonId);
}

/** Sends everything the guardian's side of this device holds. Stops at the first thing that does not arrive. */
export async function pushAll(api: Api, work: Work): Promise<Answer<unknown>> {
  const steps = [() => api.keepChild(work.child), () => api.keepInterest(work.interest), ...Object.values(work.preparations).map((preparation) => () => pushPreparation(api, preparation))];
  for (const step of steps) {
    const answer = await step();
    if (!answer.ok) return answer;
  }
  return { ok: true, value: null };
}

export type Synced = { state: 'synced'; family: FamilyWork } | { state: 'signed-out' } | { state: 'offline' };

const failed = (error: string): Synced => ({ state: error === 'signed-out' ? 'signed-out' : 'offline' });

/** Brings device and account together, by the rules above. */
export async function syncFamily(api: Api, work: Work, unsent: boolean): Promise<Synced> {
  const read = async (): Promise<Synced> => {
    const answer = await api.family();
    if (!answer.ok) return failed(answer.error);
    const family = readFamily(answer.value);
    return family ? { state: 'synced', family } : { state: 'offline' };
  };
  const first = await read();
  if (first.state !== 'synced' || (!unsent && first.family.child !== null)) return first;
  const pushed = await pushAll(api, work);
  return pushed.ok ? read() : failed(pushed.error);
}

/** The device once the family's work has taken the place of its own. The lesson on it stays, sealed for the child as the family has them. */
export function withFamily(device: Device, family: FamilyWork): Device {
  const child = family.child ?? device.child;
  return { child, interest: family.interest ?? device.interest, preparations: family.preparations, lesson: resealed(device.lesson, child) };
}

export type Fetched = { state: 'lesson'; package: LessonPackage } | { state: 'none' } | { state: 'revoked' } | { state: 'offline' };

/**
 * A paired tablet asks whether a lesson was sent to it. What arrives is read
 * by the same validator as a lesson from the device's own storage: every
 * part again, the approval against the picture, the id against the content.
 */
export async function fetchLesson(api: Api, token: string): Promise<Fetched> {
  const answer = await api.deviceLesson(token);
  if (!answer.ok) return { state: answer.error === 'revoked' ? 'revoked' : 'offline' };
  if (answer.value === null) return { state: 'none' };
  const pkg = readLessonPackage(isRecord(answer.value) ? answer.value.package : null);
  return pkg ? { state: 'lesson', package: pkg } : { state: 'none' };
}
