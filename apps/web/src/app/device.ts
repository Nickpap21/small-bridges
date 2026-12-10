import { buildLessonPackage, isReady, prepare, type ChildSettings, type LessonPackage, type Preparation, type VoiceClip } from '@small-bridges/domain';
import { buildBundledPackage, buildPackage, bundledLesson, defaultChild, demoNote, draftCheck, findLesson, lessons, pictureAbout } from '../content/bundled';
import { type TabletDb, keepPreparation, readChild, readCurrent, readInterest, readKeptPreparation, readPackage, readVoiceKept, storePackage, writeCurrent } from '../storage/tablet';

/**
 * What this device knows when the app opens. Until there are accounts the
 * guardian's pages and the child's lesson live on the same device: the
 * guardian's side works on `preparations`, the child's side reads only
 * `lesson`, a sealed package. A preparation reaches the child only by being
 * put on the device as a package, which needs an approval.
 */
export interface Device {
  child: ChildSettings;
  /** What the child loves now, in the guardian's words. */
  interest: string;
  /** The guardian's work, by lesson id. */
  preparations: Readonly<Record<string, Preparation>>;
  /** The lesson the child's side opens. */
  lesson: LessonPackage;
  /** The guardian's recorded voice: the clips whose sound is on this device. */
  voice: readonly VoiceClip[];
}

/** A new device, before anything was done on it: the class lesson with its picture as the team checked it. */
export function startingDevice(): Device {
  const { lesson, draft, approval } = bundledLesson;
  return {
    child: defaultChild,
    interest: demoNote.interest,
    preparations: { [lesson.id]: { lessonId: lesson.id, draft, approval } },
    lesson: buildBundledPackage(defaultChild),
    voice: [],
  };
}

/** The same lesson, picture and approval, sealed with the child's settings and the family's clips as they are now. */
export function resealed(pkg: LessonPackage, child: ChildSettings, voice: readonly VoiceClip[]): LessonPackage {
  const built = buildLessonPackage({ row: pkg.row, book: pkg.book, object: pkg.object, draft: pkg.draft, approval: pkg.approval, child, voice });
  return built.ok ? built.package : pkg;
}

/**
 * A stored lesson as the app has it today: the same picture and approval,
 * with the lesson's row and drawing from this version of the app (a teacher's
 * correction arrives with an update), the child's settings as they are now
 * and the clips this device holds. A picture the team checked is taken
 * afresh as well.
 */
function refreshed(stored: LessonPackage, child: ChildSettings, voice: readonly VoiceClip[]): LessonPackage {
  const entry = findLesson(stored.lesson.id);
  const shipped = stored.approval.by === 'editor' ? pictureAbout(stored.lesson.id, stored.draft.interest) : undefined;
  return (entry && buildPackage(entry, shipped ?? stored, child, voice)) ?? resealed(stored, child, voice);
}

/**
 * The guardian's work on a lesson after they chose what its picture is
 * about: the work already done if it is about that, otherwise the checked
 * picture the app ships, which they have not approved yet. Null when there
 * is no such picture.
 */
export function choosePicture(device: Pick<Device, 'preparations'>, lessonId: string, interest: string): Preparation | null {
  const existing = device.preparations[lessonId];
  if (existing?.draft.interest === interest) return existing;
  const picture = pictureAbout(lessonId, interest);
  return picture ? prepare(picture.draft) : null;
}

/** The prepared lesson as a package for this child, or null when it is not ready to be seen. */
export function lessonToOpen(device: Pick<Device, 'preparations' | 'child' | 'voice'>, lessonId: string): LessonPackage | null {
  const entry = findLesson(lessonId);
  const preparation = device.preparations[lessonId];
  if (!entry || !preparation || !isReady(preparation)) return null;
  return buildPackage(entry, preparation, device.child, device.voice);
}

/** Reads the device. Whatever is missing or does not pass the validators is replaced by the starting state. */
export async function openDevice(db: TabletDb): Promise<Device> {
  const start = startingDevice();
  const child = (await readChild(db)) ?? start.child;
  const interest = (await readInterest(db)) ?? start.interest;
  // A lesson names only clips whose sound is here: it must play with no connection.
  const voice = (await readVoiceKept(db)).filter(({ held }) => held).map(({ clip }) => clip);

  const preparations: Record<string, Preparation> = {};
  for (const entry of lessons) {
    const kept = await readKeptPreparation(db, draftCheck(entry));
    if (kept) preparations[entry.lesson.id] = kept;
  }

  const current = await readCurrent(db);
  const stored = current === null ? null : await readPackage(db, current);
  if (stored) {
    const lesson = refreshed(stored, child, voice);
    if (lesson.id !== stored.id) await storePackage(db, lesson);
    return { child, interest, preparations, lesson, voice };
  }

  // Nothing usable was put on this device yet: it starts with the class lesson.
  const lesson = resealed(start.lesson, child, voice);
  const first = lesson.lesson.id;
  const seeded = preparations[first] ?? start.preparations[first];
  if (seeded && !preparations[first]) {
    preparations[first] = seeded;
    await keepPreparation(db, seeded);
  }
  await storePackage(db, lesson);
  await writeCurrent(db, first);
  return { child, interest, preparations, lesson, voice };
}
