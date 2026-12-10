import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildStageOrder } from '@small-bridges/domain';
import { buildBundledPackage, defaultChild } from '../content/bundled';
import { TabletDb, readChild, readPackage, readRun, runKey, storePackage, writeChild, writeRun } from './tablet';

let db: TabletDb;
let n = 0;
beforeEach(() => {
  db = new TabletDb(`test-${++n}`);
});

describe('the child’s settings on the device', () => {
  it('are absent on a new device', async () => {
    expect(await readChild(db)).toBeNull();
  });

  it('come back as they were saved', async () => {
    const child = { ...defaultChild, token: 'circle' as const, sound: 'low' as const, motion: 'still' as const };
    await writeChild(db, child);
    expect(await readChild(db)).toEqual(child);
  });

  it('are repaired on the way out, whatever is in storage', async () => {
    await db.settings.put({ key: 'child', value: { name: { nominative: 'Άννα<script>' }, token: 'star', sound: 'loud' } });
    expect(await readChild(db)).toMatchObject({ name: { nominative: 'Άνναscript' }, token: 'triangle', sound: 'normal' });
    await db.settings.put({ key: 'child', value: 'nonsense' });
    expect(await readChild(db)).toBeNull();
  });
});

describe('lessons on the device', () => {
  const pkg = buildBundledPackage(defaultChild);

  it('reads back the lesson that was stored', async () => {
    await storePackage(db, pkg);
    expect(await readPackage(db, 'papi')).toEqual(pkg);
    expect(await readPackage(db, 'pita')).toBeNull();
  });

  it('does not hand out a lesson that was changed in storage', async () => {
    await db.packages.put({ lessonId: 'papi', package: { ...pkg, draft: { ...pkg.draft, sentence: 'Το παπί τρώει μια πίτα.' } } });
    expect(await readPackage(db, 'papi')).toBeNull();
  });
});

describe('the child’s place in a lesson', () => {
  const pkg = buildBundledPackage(defaultChild);

  it('is kept per lesson and found again', async () => {
    expect(await readRun(db, pkg)).toBeNull();
    await writeRun(db, pkg, { value: 'listen' });
    await writeRun(db, pkg, { value: { solve: 'join' } });
    expect(await readRun(db, pkg)).toEqual({ value: { solve: 'join' } });
  });

  it('survives a change of mark, sound or motion', async () => {
    await writeRun(db, pkg, { value: 'listen' });
    const changed = buildBundledPackage({ ...defaultChild, token: 'square', sound: 'off', motion: 'still' });
    expect(changed.id).not.toBe(pkg.id);
    expect(await readRun(db, changed)).toEqual({ value: 'listen' });
  });

  it('is dropped when the order of the stages or the way of writing changes, because the lesson is then a different walk', async () => {
    await writeRun(db, pkg, { value: 'listen' });
    const reordered = buildBundledPackage({ ...defaultChild, stageOrder: buildStageOrder(['listen', 'see']) });
    const cards = buildBundledPackage({ ...defaultChild, writingMode: 'cards' });
    expect(runKey(reordered)).not.toBe(runKey(pkg));
    expect(await readRun(db, reordered)).toBeNull();
    expect(await readRun(db, cards)).toBeNull();
  });
});
