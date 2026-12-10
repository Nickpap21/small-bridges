import { PALETTE, TOKEN_COLOUR, type ChildSettings, type LessonPackage, type Preparation, type VoiceClip, type VoiceItem } from '@small-bridges/domain';
import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { api, type Answer } from '../api/client';
import { savedInterests } from '../content/bundled';
import type { Recording } from '../lesson-play/recorder';
import { TabletDb, keepStorage } from '../storage/tablet';
import type { FamilyWork, Pictures } from './account';
import { openStore, storeWithoutStorage, type DeviceStore, type Received } from './store';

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
  /** The sounds of the guardian's voice this lesson names, by the key of what each says. They are on this device. */
  lessonSounds(): Promise<ReadonlyMap<string, Blob>>;
  /** The recording of the child and a grown-up reading this lesson together. It never leaves this device. */
  recording: {
    load(): Promise<Recording | null>;
    keep(recording: Recording): Promise<void>;
    forget(): Promise<void>;
  };
}

/**
 * The guardian's side: what the child loves and the lessons being prepared.
 * It is kept on this device, next to the child's side, and meets it in one
 * place only: `openHere`. With an account it is also kept on the server.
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
  /**
   * Asks for a picture about what the child loves, in the guardian's own
   * words. It needs the family's account and a connection, and can take a
   * minute; `signal` stops it. The picture arrives unapproved.
   */
  generate(lessonId: string, interest: string, signal?: AbortSignal): Promise<Answer<Preparation>>;
  /** The words the guardian is writing about what the child loves, kept while they move between pages. Null until they write. */
  typed: string | null;
  type(words: string): void;
  /** Keeps the guardian's work on a lesson: new words, or an approval. */
  keep(preparation: Preparation): void;
  /** Puts a prepared lesson on this device for the child. False when its picture is not approved. */
  openHere(lessonId: string): boolean;
  /** The guardian's recorded voice (board G08): one clip for a letter, a syllable or a word. */
  voice: {
    /** The clips whose sound is on this device. */
    clips: readonly VoiceClip[];
    /** Keeps a recording in place of the one before it. False when it cannot be kept. */
    record(item: VoiceItem, recording: Recording): Promise<boolean>;
    forget(item: VoiceItem): Promise<void>;
    sound(clip: VoiceClip): Promise<Blob | null>;
  };
}

/**
 * The family's account, as this device knows it. There is none until a
 * guardian signs in here, and nothing of the app needs one except sending a
 * lesson to another device.
 */
export interface Account {
  /** The address of the guardian signed in on this device, or null. */
  email: string | null;
  /** True while changes made here have not reached the account. They are sent when there is a connection. */
  unsent: boolean;
  askCode(email: string): Promise<Answer<unknown>>;
  signIn(email: string, code: string): Promise<Answer<unknown>>;
  signOut(): Promise<void>;
  look(): Promise<Answer<FamilyWork>>;
  addTablet(code: string): Promise<Answer<unknown>>;
  removeTablet(id: string): Promise<Answer<unknown>>;
  send(lessonId: string): Promise<Answer<unknown>>;
  forgetFamily(): Promise<Answer<unknown>>;
  /** How pictures in the guardian's own words stand: how many are left today, and whose key makes them. */
  pictures(): Promise<Answer<Pictures>>;
  /** Gives the family's own key to the server. Only whose it is and how it ends ever comes back. */
  keepKey(provider: string, key: string): Promise<Answer<Pictures['ownKey']>>;
  forgetKey(): Promise<Answer<unknown>>;
}

/** This device as a tablet that takes its lessons from a family's account. */
export interface Pairing {
  paired: boolean;
  pair(token: string): Promise<Received>;
  ask(): Promise<Received>;
  /** Empties this device completely. It starts again as new. */
  empty(): Promise<void>;
}

const TabletContext = createContext<Tablet | null>(null);
const FamilyContext = createContext<Family | null>(null);
const AccountContext = createContext<Account | null>(null);
const PairingContext = createContext<Pairing | null>(null);

function need<T>(value: T | null, name: string): T {
  if (!value) throw new Error(`${name} needs a TabletProvider above it`);
  return value;
}

export const useTablet = (): Tablet => need(useContext(TabletContext), 'useTablet');
export const useFamily = (): Family => need(useContext(FamilyContext), 'useFamily');
export const useAccount = (): Account => need(useContext(AccountContext), 'useAccount');
export const usePairing = (): Pairing => need(useContext(PairingContext), 'usePairing');

/** The colour that goes with the child's mark, as a CSS colour. */
export function tokenColour(child: ChildSettings): string {
  return PALETTE[TOKEN_COLOUR[child.token]];
}

export function TabletProvider({ children }: { children: ReactNode }) {
  const [store, setStore] = useState<DeviceStore | null>(null);

  useEffect(() => {
    let current = true;
    const db = new TabletDb();
    openStore(db, api, navigator.onLine)
      .catch((error: unknown) => {
        console.error(error);
        return storeWithoutStorage(api);
      })
      .then((opened) => {
        if (current) setStore(opened);
      });
    void keepStorage();
    return () => {
      current = false;
      db.close();
    };
  }, []);

  // Changes that did not reach the account go when the connection is back.
  useEffect(() => {
    if (!store) return;
    const online = () => void store.catchUp();
    window.addEventListener('online', online);
    return () => window.removeEventListener('online', online);
  }, [store]);

  // Reading the device takes a moment; until then there is nothing to show, and nothing is shown.
  return store ? <Sides store={store}>{children}</Sides> : null;
}

function Sides({ store, children }: { store: DeviceStore; children: ReactNode }) {
  const known = useSyncExternalStore(store.subscribe, store.snapshot);
  const { child, lesson, interest, preparations, membership, voice } = known;
  const [typed, type] = useState<string | null>(null);

  // The motion level lives on the document root, where the style sheet reads it.
  useEffect(() => {
    document.documentElement.dataset.motion = child.motion;
  }, [child.motion]);

  const tablet = useMemo<Tablet>(
    () => ({
      child,
      lesson,
      changeChild: store.changeChild,
      loadRun: store.loadRun,
      saveRun: store.saveRun,
      lessonSounds: store.lessonSounds,
      recording: { load: store.loadRecording, keep: store.keepRecording, forget: store.forgetRecording },
    }),
    [store, child, lesson],
  );
  const family = useMemo<Family>(
    () => ({
      interest,
      interests: savedInterests,
      preparations,
      choose: store.choose,
      generate: store.generate,
      typed,
      type,
      keep: (preparation) => store.keep(preparation),
      openHere: store.openHere,
      voice: { clips: voice, record: store.recordVoice, forget: store.forgetVoice, sound: store.voiceSound },
    }),
    [store, interest, preparations, typed, voice],
  );
  const account = useMemo<Account>(
    () => ({
      email: membership.account,
      unsent: membership.unsent,
      askCode: store.askCode,
      signIn: store.signIn,
      signOut: store.signOut,
      look: store.look,
      addTablet: store.addTablet,
      removeTablet: store.removeTablet,
      send: store.send,
      forgetFamily: store.forgetFamily,
      pictures: store.pictures,
      keepKey: store.keepKey,
      forgetKey: store.forgetKey,
    }),
    [store, membership.account, membership.unsent],
  );
  const pairing = useMemo<Pairing>(() => ({ paired: membership.link !== null, pair: store.pair, ask: store.ask, empty: store.empty }), [store, membership.link]);

  return (
    <TabletContext.Provider value={tablet}>
      <FamilyContext.Provider value={family}>
        <AccountContext.Provider value={account}>
          <PairingContext.Provider value={pairing}>{children}</PairingContext.Provider>
        </AccountContext.Provider>
      </FamilyContext.Provider>
    </TabletContext.Provider>
  );
}
