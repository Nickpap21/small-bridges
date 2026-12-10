import { contentHash, readLessonPackage, sanitizeChildSettings, type ChildSettings, type LessonPackage } from '@small-bridges/domain';
import Dexie, { type Table } from 'dexie';

/**
 * What this device keeps: the child's settings, the lessons that were sent
 * to it, and where the child is in each. Everything is read back through the
 * domain's validators; what does not pass is treated as absent.
 *
 * Nothing here leaves the device. There are no ids of people, only the
 * lesson's own id.
 */
interface SettingsRecord {
  key: 'child';
  value: unknown;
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

export class TabletDb extends Dexie {
  settings!: Table<SettingsRecord, string>;
  packages!: Table<PackageRecord, string>;
  runs!: Table<RunRecord, string>;

  constructor(name = 'small-bridges') {
    super(name);
    this.version(1).stores({ settings: 'key', packages: 'lessonId', runs: 'lessonId' });
  }
}

/** Bump when the shape of a saved run changes; older runs are then started afresh. */
const RUN_SCHEMA = 1;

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
