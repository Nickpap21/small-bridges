import { PALETTE, TOKEN_COLOUR, sanitizeChildSettings, type ChildSettings, type LessonPackage } from '@small-bridges/domain';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { buildBundledPackage, bundledLesson, defaultChild } from '../content/bundled';
import type { Recording } from '../lesson-play/recorder';
import {
  TabletDb,
  forgetOldRecordings,
  forgetRecording,
  keepRecording,
  keepStorage,
  readChild,
  readPackage,
  readRecording,
  readRun,
  storePackage,
  writeChild,
  writeRun,
} from '../storage/tablet';

/**
 * What this device knows: the child it is set up for and the lesson that is
 * on it. Until there are accounts (Milestone 2) the parent's pages and the
 * child's lesson are on the same device and meet here.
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

const TabletContext = createContext<Tablet | null>(null);

export function useTablet(): Tablet {
  const tablet = useContext(TabletContext);
  if (!tablet) throw new Error('useTablet needs a TabletProvider above it');
  return tablet;
}

/** The colour that goes with the child's mark, as a CSS colour. */
export function tokenColour(child: ChildSettings): string {
  return PALETTE[TOKEN_COLOUR[child.token]];
}

/** Storage can fail (a full disk, a private window). The lesson must still run; it just will not be remembered. */
function quietly(work: Promise<unknown>): void {
  work.catch((error: unknown) => console.error(error));
}

async function open(db: TabletDb): Promise<{ child: ChildSettings; lesson: LessonPackage }> {
  // Recordings of a child's voice are not kept longer than they are needed.
  await forgetOldRecordings(db, Date.now()).catch((error: unknown) => console.error(error));
  const child = (await readChild(db)) ?? defaultChild;
  const built = buildBundledPackage(child);
  const stored = await readPackage(db, bundledLesson.lesson.id);
  if (stored?.id === built.id) return { child, lesson: stored };
  await storePackage(db, built);
  return { child, lesson: built };
}

interface Opened {
  /** Null when the device's storage could not be opened; the lesson then runs without being remembered. */
  db: TabletDb | null;
  child: ChildSettings;
  lesson: LessonPackage;
}

export function TabletProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Opened | null>(null);

  useEffect(() => {
    let current = true;
    const db = new TabletDb();
    open(db)
      .then((opened): Opened => ({ db, ...opened }))
      .catch((error: unknown): Opened => {
        console.error(error);
        return { db: null, child: defaultChild, lesson: buildBundledPackage(defaultChild) };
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
        const resealed = buildBundledPackage(child);
        setState({ db, child, lesson: resealed });
        if (db) quietly(Promise.all([writeChild(db, child), storePackage(db, resealed)]));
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

  // Reading the device takes a moment; until then there is nothing to show, and nothing is shown.
  if (!tablet) return null;
  return <TabletContext.Provider value={tablet}>{children}</TabletContext.Provider>;
}
