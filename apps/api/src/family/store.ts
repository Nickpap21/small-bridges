import { and, count, eq, gt, inArray, lt, sql } from 'drizzle-orm';
import type { CodeRecord, Pairing, VoiceClip } from '@small-bridges/domain';
import type { Db } from '../db/client';
import { aiKeys, children, codeSends, devices, families, generations, guardians, pairingTries, pairings, preparations, sentLessons, sessions, signInCodes, voiceClips } from '../db/schema';

/**
 * Reading and writing the family's rows. Nothing here decides anything: the
 * rules are in the domain and the routes apply them. What comes back from a
 * JSON column is `unknown` on purpose; the caller reads it through the
 * domain's validators like anything else that was stored.
 */

export interface SignedIn {
  guardianId: string;
  familyId: string;
  email: string;
  expiresAt: number;
}

export interface StoredDevice {
  id: string;
  familyId: string;
  holds: string | null;
  pairedAt: number;
}

export function familyStore(db: Db) {
  return {
    // Sign-in codes

    async sendsSince(email: string, since: number): Promise<number[]> {
      const rows = await db.select({ sentAt: codeSends.sentAt }).from(codeSends).where(and(eq(codeSends.email, email), gt(codeSends.sentAt, new Date(since))));
      return rows.map((row) => row.sentAt.getTime());
    },

    /** Keeps the new code in place of any older one for this address, and notes that one was sent. */
    async keepCode(email: string, codeHash: string, record: CodeRecord, now: number, forgetSendsBefore: number): Promise<void> {
      await db.transaction(async (tx) => {
        await tx.delete(codeSends).where(lt(codeSends.sentAt, new Date(forgetSendsBefore)));
        // An address that asked and never came back is not kept once its code has run out.
        await tx.delete(signInCodes).where(lt(signInCodes.expiresAt, new Date(now)));
        await tx.insert(codeSends).values({ email, sentAt: new Date(now) });
        const values = { codeHash, expiresAt: new Date(record.expiresAt), triesLeft: record.triesLeft };
        await tx
          .insert(signInCodes)
          .values({ email, ...values })
          .onConflictDoUpdate({ target: signInCodes.email, set: values });
      });
    },

    /**
     * Takes one try from the code kept for this address and returns the code as it was before the try.
     * It is one statement, so tries made at the same moment cannot all count as the first.
     * Null when there is no code, its time is over, or it has no tries left.
     */
    async takeTry(email: string, now: number): Promise<(CodeRecord & { codeHash: string }) | null> {
      const [row] = await db
        .update(signInCodes)
        .set({ triesLeft: sql`${signInCodes.triesLeft} - 1` })
        .where(and(eq(signInCodes.email, email), gt(signInCodes.triesLeft, 0), gt(signInCodes.expiresAt, new Date(now))))
        .returning();
      return row ? { codeHash: row.codeHash, expiresAt: row.expiresAt.getTime(), triesLeft: row.triesLeft + 1 } : null;
    },

    async dropCode(email: string): Promise<void> {
      await db.delete(signInCodes).where(eq(signInCodes.email, email));
    },

    // Guardians and sessions

    /** The guardian with this address. The first time an address signs in, a guardian and an empty family are made for it. */
    async guardianFor(email: string): Promise<{ guardianId: string; familyId: string; isNew: boolean }> {
      return db.transaction(async (tx) => {
        const [known] = await tx.select().from(guardians).where(eq(guardians.email, email));
        if (known) return { guardianId: known.id, familyId: known.familyId, isNew: false };
        const [family] = await tx.insert(families).values({}).returning({ id: families.id });
        if (!family) throw new Error('no family was made');
        const [guardian] = await tx.insert(guardians).values({ email, familyId: family.id }).returning({ id: guardians.id });
        if (!guardian) throw new Error('no guardian was made');
        return { guardianId: guardian.id, familyId: family.id, isNew: true };
      });
    },

    async startSession(tokenHash: string, guardianId: string, expiresAt: number, now: number): Promise<void> {
      await db.delete(sessions).where(lt(sessions.expiresAt, new Date(now)));
      await db.insert(sessions).values({ tokenHash, guardianId, expiresAt: new Date(expiresAt) });
    },

    async signedIn(tokenHash: string): Promise<SignedIn | null> {
      const [row] = await db
        .select({ guardianId: guardians.id, familyId: guardians.familyId, email: guardians.email, expiresAt: sessions.expiresAt })
        .from(sessions)
        .innerJoin(guardians, eq(guardians.id, sessions.guardianId))
        .where(eq(sessions.tokenHash, tokenHash));
      return row ? { ...row, expiresAt: row.expiresAt.getTime() } : null;
    },

    async endSession(tokenHash: string): Promise<void> {
      await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
    },

    // The family's work

    async family(familyId: string): Promise<{ interest: string | null; currentLesson: string | null; child: unknown; preparations: unknown[]; sent: unknown; voice: unknown[] } | null> {
      const [family] = await db.select().from(families).where(eq(families.id, familyId));
      if (!family) return null;
      const [child] = await db.select().from(children).where(eq(children.familyId, familyId));
      const work = await db.select().from(preparations).where(eq(preparations.familyId, familyId));
      const [sent] = await db.select().from(sentLessons).where(eq(sentLessons.familyId, familyId));
      const voice = await db.select().from(voiceClips).where(eq(voiceClips.familyId, familyId));
      return { interest: family.interest, currentLesson: family.currentLesson, child: child?.settings ?? null, preparations: work.map((row) => row.preparation), sent: sent?.package ?? null, voice };
    },

    // The guardian's voice

    /** Keeps a clip in place of the one that was there for the same letter, syllable or word. */
    async keepClip(familyId: string, clip: VoiceClip): Promise<void> {
      const values = { kind: clip.kind, text: clip.text, clip: clip.clip, type: clip.type, size: clip.size };
      await db
        .insert(voiceClips)
        .values({ familyId, key: clip.key, ...values })
        .onConflictDoUpdate({ target: [voiceClips.familyId, voiceClips.key], set: values });
    },

    async forgetClip(familyId: string, key: string): Promise<void> {
      await db.delete(voiceClips).where(and(eq(voiceClips.familyId, familyId), eq(voiceClips.key, key)));
    },

    async keepChild(familyId: string, settings: unknown): Promise<void> {
      await db.insert(children).values({ familyId, settings }).onConflictDoUpdate({ target: children.familyId, set: { settings } });
    },

    async keepInterest(familyId: string, interest: string): Promise<void> {
      await db.update(families).set({ interest }).where(eq(families.id, familyId));
    },

    async preparation(familyId: string, lessonId: string): Promise<unknown> {
      const [row] = await db.select().from(preparations).where(and(eq(preparations.familyId, familyId), eq(preparations.lessonId, lessonId)));
      return row?.preparation ?? null;
    },

    async keepPreparation(familyId: string, lessonId: string, preparation: unknown): Promise<void> {
      await db
        .insert(preparations)
        .values({ familyId, lessonId, preparation })
        .onConflictDoUpdate({ target: [preparations.familyId, preparations.lessonId], set: { preparation } });
    },

    async keepSent(familyId: string, lessonId: string, pkg: unknown, now: number): Promise<void> {
      await db.transaction(async (tx) => {
        const values = { package: pkg, sentAt: new Date(now) };
        await tx
          .insert(sentLessons)
          .values({ familyId, ...values })
          .onConflictDoUpdate({ target: sentLessons.familyId, set: values });
        await tx.update(families).set({ currentLesson: lessonId }).where(eq(families.id, familyId));
      });
    },

    /** Replaces the sent package without counting it as sent again (the child's settings changed). */
    async resealSent(familyId: string, pkg: unknown): Promise<void> {
      await db.update(sentLessons).set({ package: pkg }).where(eq(sentLessons.familyId, familyId));
    },

    // Tablets

    async startPairing(code: string, secretHash: string, pairing: Pairing, now: number): Promise<string | null> {
      await db.delete(pairings).where(lt(pairings.expiresAt, new Date(now)));
      const [row] = await db
        .insert(pairings)
        .values({ code, secretHash, expiresAt: new Date(pairing.expiresAt) })
        .onConflictDoNothing({ target: pairings.code })
        .returning({ id: pairings.id });
      return row?.id ?? null;
    },

    async pairingsWaiting(now: number): Promise<number> {
      const [row] = await db.select({ waiting: count() }).from(pairings).where(gt(pairings.expiresAt, new Date(now)));
      return row?.waiting ?? 0;
    },

    async pairing(id: string): Promise<(Pairing & { secretHash: string }) | null> {
      const [row] = await db.select().from(pairings).where(eq(pairings.id, id));
      return row ? { secretHash: row.secretHash, expiresAt: row.expiresAt.getTime(), familyId: row.familyId } : null;
    },

    async triesSince(guardianId: string, since: number): Promise<number[]> {
      const rows = await db.select({ triedAt: pairingTries.triedAt }).from(pairingTries).where(and(eq(pairingTries.guardianId, guardianId), gt(pairingTries.triedAt, new Date(since))));
      return rows.map((row) => row.triedAt.getTime());
    },

    /** Notes the try, then gives the waiting tablet with this code to the family. False when no tablet is waiting with it. */
    async claimPairing(guardianId: string, familyId: string, code: string, now: number, forgetTriesBefore: number): Promise<boolean> {
      return db.transaction(async (tx) => {
        await tx.delete(pairingTries).where(lt(pairingTries.triedAt, new Date(forgetTriesBefore)));
        await tx.insert(pairingTries).values({ guardianId, triedAt: new Date(now) });
        const claimed = await tx
          .update(pairings)
          .set({ familyId })
          .where(and(eq(pairings.code, code), gt(pairings.expiresAt, new Date(now))))
          .returning({ id: pairings.id });
        return claimed.length > 0;
      });
    },

    /** Turns a claimed pairing into a tablet of the family. The pairing is over either way. */
    async finishPairing(id: string, familyId: string, tokenHash: string): Promise<void> {
      await db.transaction(async (tx) => {
        await tx.delete(pairings).where(eq(pairings.id, id));
        await tx.insert(devices).values({ familyId, tokenHash });
      });
    },

    async endPairing(id: string): Promise<void> {
      await db.delete(pairings).where(eq(pairings.id, id));
    },

    async device(tokenHash: string): Promise<StoredDevice | null> {
      const [row] = await db.select().from(devices).where(eq(devices.tokenHash, tokenHash));
      return row ? { id: row.id, familyId: row.familyId, holds: row.holds, pairedAt: row.pairedAt.getTime() } : null;
    },

    async devices(familyId: string): Promise<StoredDevice[]> {
      const rows = await db.select().from(devices).where(eq(devices.familyId, familyId)).orderBy(devices.pairedAt);
      return rows.map((row) => ({ id: row.id, familyId: row.familyId, holds: row.holds, pairedAt: row.pairedAt.getTime() }));
    },

    async deviceHolds(deviceId: string, packageId: string): Promise<void> {
      await db.update(devices).set({ holds: packageId }).where(eq(devices.id, deviceId));
    },

    async forgetDevice(familyId: string, deviceId: string): Promise<boolean> {
      const gone = await db
        .delete(devices)
        .where(and(eq(devices.id, deviceId), eq(devices.familyId, familyId)))
        .returning({ id: devices.id });
      return gone.length > 0;
    },

    // Pictures asked of an AI model

    /** Puts a generated picture in place of the lesson's work, with what it is about, or neither. */
    async keepGenerated(familyId: string, lessonId: string, preparation: unknown, interest: string): Promise<void> {
      await db.transaction(async (tx) => {
        await tx.update(families).set({ interest }).where(eq(families.id, familyId));
        await tx
          .insert(preparations)
          .values({ familyId, lessonId, preparation })
          .onConflictDoUpdate({ target: [preparations.familyId, preparations.lessonId], set: { preparation } });
      });
    },

    /** When this family asked for pictures on the owner's key since then. */
    async generationsSince(familyId: string, since: number): Promise<number[]> {
      const rows = await db.select({ madeAt: generations.madeAt }).from(generations).where(and(eq(generations.familyId, familyId), gt(generations.madeAt, new Date(since))));
      return rows.map((row) => row.madeAt.getTime());
    },

    /** How many pictures all families together asked for on the owner's key since then. */
    async generationsByAll(since: number): Promise<number> {
      const [row] = await db.select({ made: count() }).from(generations).where(gt(generations.madeAt, new Date(since)));
      return row?.made ?? 0;
    },

    /** Notes that a picture is being asked for, and forgets the ones too old to matter. Gives back the note, so it can be taken out again. */
    async countGeneration(familyId: string, now: number, forgetBefore: number): Promise<string> {
      return db.transaction(async (tx) => {
        await tx.delete(generations).where(lt(generations.madeAt, new Date(forgetBefore)));
        const [row] = await tx.insert(generations).values({ familyId, madeAt: new Date(now) }).returning({ id: generations.id });
        if (!row) throw new Error('no generation was noted');
        return row.id;
      });
    },

    async uncountGeneration(id: string): Promise<void> {
      await db.delete(generations).where(eq(generations.id, id));
    },

    async aiKey(familyId: string): Promise<{ provider: string; sealed: string; ending: string } | null> {
      const [row] = await db.select().from(aiKeys).where(eq(aiKeys.familyId, familyId));
      return row ? { provider: row.provider, sealed: row.sealed, ending: row.ending } : null;
    },

    async keepAiKey(familyId: string, provider: string, sealed: string, ending: string): Promise<void> {
      const values = { provider, sealed, ending };
      await db
        .insert(aiKeys)
        .values({ familyId, ...values })
        .onConflictDoUpdate({ target: aiKeys.familyId, set: values });
    },

    async forgetAiKey(familyId: string): Promise<void> {
      await db.delete(aiKeys).where(eq(aiKeys.familyId, familyId));
    },

    // Leaving

    async guardianEmails(familyId: string): Promise<string[]> {
      const rows = await db.select({ email: guardians.email }).from(guardians).where(eq(guardians.familyId, familyId));
      return rows.map((row) => row.email);
    },

    /** Removes the family and everything that hangs from it: guardians, sessions, the child, the work, the sent lesson, tablets, its own provider key, the times it asked for pictures, and codes waiting for its addresses. */
    async forgetFamily(familyId: string): Promise<void> {
      await db.transaction(async (tx) => {
        const emails = (await tx.select({ email: guardians.email }).from(guardians).where(eq(guardians.familyId, familyId))).map((row) => row.email);
        if (emails.length > 0) {
          await tx.delete(signInCodes).where(inArray(signInCodes.email, emails));
          await tx.delete(codeSends).where(inArray(codeSends.email, emails));
        }
        await tx.delete(families).where(eq(families.id, familyId));
      });
    },
  };
}

export type FamilyStore = ReturnType<typeof familyStore>;
