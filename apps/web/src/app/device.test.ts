import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { approvePreparation, buildLessonPackage, isReady, readLessonPackage } from '@small-bridges/domain';
import { buildBundledPackage, bundledLesson, defaultChild } from '../content/bundled';
import { TabletDb, keepPreparation, readCurrent, readKeptPreparation, readPackage, storePackage, writeChild, writeCurrent, writeInterest } from '../storage/tablet';
import { choosePicture, lessonToOpen, openDevice, resealed, startingDevice } from './device';

let db: TabletDb;
let n = 0;
beforeEach(() => {
  db = new TabletDb(`device-${++n}`);
});
const NOW = '2026-12-10T09:00:00Z';

describe('a new device', () => {
  it('starts with the class lesson as the team checked it, so the app can be tried before there is a family', async () => {
    const device = await openDevice(db);
    expect(device.child).toEqual(defaultChild);
    expect(device.interest).toBe('το δελτίο καιρού');
    expect(device.lesson).toEqual(buildBundledPackage(defaultChild));
    expect(Object.keys(device.preparations)).toEqual(['papi']);
    expect(device.preparations.papi?.approval?.by).toBe('editor');
  });

  it('keeps what it started with', async () => {
    const first = await openDevice(db);
    expect(await readCurrent(db)).toBe('papi');
    expect(await readPackage(db, 'papi')).toEqual(first.lesson);
    expect(await openDevice(db)).toEqual(first);
  });

  it('is the same when its storage cannot be opened at all', async () => {
    expect(startingDevice()).toEqual(await openDevice(db));
  });
});

describe('a device that has been used', () => {
  it('opens with the child’s own settings and interest', async () => {
    await openDevice(db);
    const child = { ...defaultChild, token: 'circle' as const, writingMode: 'cards' as const };
    await writeChild(db, child);
    await writeInterest(db, 'τα τρένα');
    const device = await openDevice(db);
    expect(device.child).toEqual(child);
    expect(device.interest).toBe('τα τρένα');
    // The lesson on the device follows the child's settings.
    expect(device.lesson.child).toEqual(child);
    expect(await readPackage(db, 'papi')).toEqual(device.lesson);
  });

  it('opens with the lesson that was put on it last', async () => {
    let device = await openDevice(db);
    const chosen = choosePicture(device, 'pita', 'τα τρένα');
    if (!chosen) throw new Error('no picture');
    const approved = approvePreparation(chosen, NOW);
    await keepPreparation(db, approved);
    device = await openDevice(db);
    const pita = lessonToOpen(device, 'pita');
    if (!pita) throw new Error('not ready');
    await storePackage(db, pita);
    await writeCurrent(db, 'pita');

    device = await openDevice(db);
    expect(device.lesson.lesson.word).toBe('πίτα');
    expect(device.lesson.draft.interest).toBe('τα τρένα');
    expect(device.lesson.approval.by).toBe('guardian');
    expect(Object.keys(device.preparations).sort()).toEqual(['papi', 'pita']);
  });

  it('opens a stored lesson with the lesson’s row as this version of the app has it', async () => {
    const { row, bookTitle, object, draft, approval } = bundledLesson;
    const old = buildLessonPackage({ row: { ...row, pages: '12-13' }, book: bookTitle, object, draft, approval, child: defaultChild, voice: [] });
    if (!old.ok) throw new Error(old.reason);
    await storePackage(db, old.package);
    await writeCurrent(db, 'papi');
    const device = await openDevice(db);
    expect(device.lesson.lesson.pages).toEqual({ from: 10, to: 11 });
    expect(device.lesson).toEqual(buildBundledPackage(defaultChild));
    expect(await readPackage(db, 'papi')).toEqual(device.lesson);
  });

  it('falls back to the starting lesson when the one it should open is gone or was changed in storage', async () => {
    await openDevice(db);
    await writeCurrent(db, 'pita');
    expect((await openDevice(db)).lesson.lesson.id).toBe('papi');

    const pkg = buildBundledPackage(defaultChild);
    await db.packages.put({ lessonId: 'papi', package: { ...pkg, draft: { ...pkg.draft, sentence: 'Το παπί τρώει μια πίτα.' } } });
    await writeCurrent(db, 'papi');
    expect((await openDevice(db)).lesson).toEqual(pkg);
  });

  it('does not let a preparation that is not approved change the lesson on the device', async () => {
    let device = await openDevice(db);
    const chosen = choosePicture(device, 'papi', 'τα τρένα');
    if (!chosen) throw new Error('no picture');
    await keepPreparation(db, chosen);
    device = await openDevice(db);
    expect(device.preparations.papi?.draft.interest).toBe('τα τρένα');
    expect(device.lesson.draft.interest).toBe('το δελτίο καιρού');
    expect(lessonToOpen(device, 'papi')).toBeNull();
  });
});

describe('choosing what the picture is about', () => {
  it('takes the checked picture of that lesson, not yet approved for this child', async () => {
    const device = await openDevice(db);
    const chosen = choosePicture(device, 'patata', 'τα φρούτα στον πάγκο');
    expect(chosen?.lessonId).toBe('patata');
    expect(chosen?.draft.sentence).toBe('Η πατάτα είναι στον πάγκο.');
    expect(chosen?.approval).toBeNull();
  });

  it('keeps the work already done when the interest is the same', async () => {
    const device = await openDevice(db);
    expect(choosePicture(device, 'papi', 'το δελτίο καιρού')).toBe(device.preparations.papi);
  });

  it('is nothing when there is no such lesson or no picture about that', async () => {
    const device = await openDevice(db);
    expect(choosePicture(device, 'papi', 'οι δεινόσαυροι')).toBeNull();
    expect(choosePicture(device, 'nothing', 'τα τρένα')).toBeNull();
  });
});

describe('putting a prepared lesson on the device', () => {
  it('seals it with the child’s settings as they are now', async () => {
    const device = await openDevice(db);
    const child = { ...defaultChild, writingMode: 'cards' as const };
    const pkg = lessonToOpen({ ...device, child }, 'papi');
    expect(pkg?.child).toEqual(child);
    expect(pkg && readLessonPackage(JSON.parse(JSON.stringify(pkg)))).toEqual(pkg);
  });

  it('is refused for a lesson that is not prepared, or whose picture is not approved', async () => {
    const device = await openDevice(db);
    expect(lessonToOpen(device, 'pita')).toBeNull();
    const chosen = choosePicture(device, 'pita', 'τα τρένα');
    if (!chosen) throw new Error('no picture');
    expect(isReady(chosen)).toBe(false);
    expect(lessonToOpen({ ...device, preparations: { ...device.preparations, pita: chosen } }, 'pita')).toBeNull();
  });
});

describe('a change of the child’s settings', () => {
  it('seals the same lesson again, with the same picture and approval', () => {
    const pkg = buildBundledPackage(defaultChild);
    const child = { ...defaultChild, sound: 'off' as const };
    const again = resealed(pkg, child, []);
    expect(again.child).toEqual(child);
    expect(again.id).not.toBe(pkg.id);
    expect({ ...again, id: '', child: null }).toEqual({ ...pkg, id: '', child: null });
    expect(resealed(pkg, defaultChild, [])).toEqual(pkg);
  });

  it('is kept with the seeded preparation', async () => {
    await openDevice(db);
    expect(await readKeptPreparation(db, { lessonId: 'papi', word: 'παπί', object: bundledLesson.object })).not.toBeNull();
  });
});
