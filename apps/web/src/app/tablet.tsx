import { PALETTE, TOKEN_COLOUR, sanitizeChildSettings, type ChildSettings, type LessonPackage, type Preparation } from '@small-bridges/domain';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { savedInterests } from '../content/bundled';
import type { Recording } from '../lesson-play/recorder';
import {
  TabletDb,
  forgetOldRecordings,
  forgetRecording,
  keepPreparation,
  keepRecording,
  keepStorage,
  readRecording,
  readRun,
  storePackage,
  writeChild,
  writeCurrent,
  writeInterest,
  writeRun,
} from '../storage/tablet';
import { choosePicture, lessonToOpen, openDevice, resealed, startingDevice, type Device } from './device';

/**
 * The child's side of this device: the child it is set up for and the lesson
 * that is on it. It reads only sealed lesson packages.
 */
export interface Tablet {
  child: ChildSettings;
  /** The lesson on this device, sealed with the child's settings. */
  lesson: LessonPackage;
  /** Changes the child's settings and puts the lesson on the device again with them. */
  changeChild(change: Partial<ChildSettings>): void;
  /** The child's saved place in the lesson, if there is one. */
  loadRun(): Promise<unknown>;
  saveRun(snapshot: unknown): void;
  /** The recording of the child and a grown-up reading this lesson together. It never leaves this device. */
  recording: {
    load(): Promise<Recording | null>;
    keep(recording: Recording): Promise<void>;
    forget(): Promise<void>;
  };
}

/**
 * The guardian's side: what the child loves and the lessons being prepared.
 * Until there are accounts it is kept on this device, next to the child's
 * side, and meets it in one place only: `openHere`.
 */
export interface Family {
  /** What the child loves now, in the guardian's words. */
  interest: string;
  /** The interests the family has saved. */
  interests: readonly string[];
  /** The guardian's work, by lesson id. */
  preparations: Readonly<Record<string, Preparation>>;
  /** Chooses what the picture of a lesson is about. False when there is no picture about that. */
  choose(lessonId: string, interest: string): boolean;
  /** Keeps the guardian's work on a lesson: new words, or an approval. */
  keep(preparation: Preparation): void;
  /** Puts a prepared lesson on this device for the child. False when its picture is not approved. */
  openHere(lessonId: string): boolean;
}

const TabletContext = createContext<Tablet | null>(null);

const FamilyContext = createContext<Family | null>(null);

export function useTablet(): Tablet {
  const tablet = useContext(TabletContext);
  if (!tablet) throw new Error('useTablet needs a TabletProvider above it');
  return tablet;
}

export function useFamily(): Family {
  const family = useContext(FamilyContext);
  if (!family) throw new Error('useFamily needs a TabletProvider above it');
  return family;
}

/** The colour that goes with the child's mark, as a CSS colour. */
export function tokenColour(child: ChildSettings): string {
  return PALETTE[TOKEN_COLOUR[child.token]];
}

/** Storage can fail (a full disk, a private window). The lesson must still run; it just will not be remembered. */
function quietly(work: Promise<unknown>): void {
  work.catch((error: unknown) => console.error(error));
}

interface Opened extends Device {
  /** Null when the device's storage could not be opened; everything then works without being remembered. */
  db: TabletDb | null;
}

async function open(db: TabletDb): Promise<Opened> {
  // Recordings of a child's voice are not kept longer than they are needed.
  await forgetOldRecordings(db, Date.now()).catch((error: unknown) => console.error(error));
  return { db, ...(await openDevice(db)) };
}

export function TabletProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Opened | null>(null);

  useEffect(() => {
    let current = true;
    const db = new TabletDb();
    open(db)
      .catch((error: unknown): Opened => {
        console.error(error);
        return { db: null, ...startingDevice() };
      })
      .then((opened) => {
        if (current) setState(opened);
      });
    void keepStorage();
    return () => {
      current = false;
      db.close();
    };
  }, []);

  // The motion level lives on the document root, where the style sheet reads it.
  const motion = state?.child.motion;
  useEffect(() => {
    if (motion) document.documentElement.dataset.motion = motion;
  }, [motion]);

  const tablet = useMemo<Tablet | null>(() => {
    if (!state) return null;
    const { db, lesson } = state;
    return {
      child: state.child,
      lesson,
      changeChild(change) {
        const child = sanitizeChildSettings({ ...state.child, ...change });
        if (!child) return;
        const again = resealed(lesson, child);
        setState({ ...state, child, lesson: again });
        if (db) quietly(Promise.all([writeChild(db, child), storePackage(db, again)]));
      },
      loadRun: () => (db ? readRun(db, lesson).catch(() => null) : Promise.resolve(null)),
      saveRun(snapshot) {
        if (db) quietly(writeRun(db, lesson, snapshot));
      },
      recording: {
        load: () => (db ? readRecording(db, lesson.lesson.id).catch(() => null) : Promise.resolve(null)),
        keep: (recording) => (db ? keepRecording(db, lesson.lesson.id, recording, Date.now()) : Promise.reject(new Error('no storage'))),
        forget: () => (db ? forgetRecording(db, lesson.lesson.id) : Promise.resolve()),
      },
    };
  }, [state]);

  const family = useMemo<Family | null>(() => {
    if (!state) return null;
    const { db } = state;
    const keep = (preparation: Preparation, interest = state.interest) => {
      setState({ ...state, interest, preparations: { ...state.preparations, [preparation.lessonId]: preparation } });
      if (db) quietly(Promise.all([keepPreparation(db, preparation), writeInterest(db, interest)]));
    };
    return {
      interest: state.interest,
      interests: savedInterests,
      preparations: state.preparations,
      choose(lessonId, interest) {
        const preparation = choosePicture(state, lessonId, interest);
        if (preparation) keep(preparation, interest);
        return preparation !== null;
      },
      keep: (preparation) => keep(preparation),
      openHere(lessonId) {
        const lesson = lessonToOpen(state, lessonId);
        if (!lesson) return false;
        setState({ ...state, lesson });
        if (db) quietly(Promise.all([storePackage(db, lesson), writeCurrent(db, lessonId)]));
        return true;
      },
    };
  }, [state]);

  // Reading the device takes a moment; until then there is nothing to show, and nothing is shown.
  if (!tablet || !family) return null;
  return (
    <TabletContext.Provider value={tablet}>
      <FamilyContext.Provider value={family}>{children}</FamilyContext.Provider>
    </TabletContext.Provider>
  );
}
