import {
  CLIP_MAX_BYTES,
  GENERATION_WINDOW_HOURS,
  PAIRING_TRY_MINUTES,
  SEND_WINDOW_MINUTES,
  SESSION_DAYS,
  VOICE_CLIPS_AT_MOST,
  approvePreparation,
  buildLessonPackage,
  clipLooksRight,
  draftFromGeneration,
  generationRequest,
  generationsLeft,
  issueCode,
  judgeCode,
  keyEnding,
  maySendCode,
  mayTryPairing,
  pairingState,
  prepare,
  readClipType,
  readCode,
  readEmail,
  readKeyProvider,
  readLessonPackage,
  readPreparation,
  readProviderKey,
  readVoice,
  sanitizeChildSettings,
  sanitizeInterest,
  sessionState,
  startPairing,
  startSession,
  voiceItem,
  type ChildSettings,
  type KeyProvider,
  type LessonPackage,
  type Preparation,
  type VoiceClip,
} from '@small-bridges/domain';
import { Hono, type Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { createMiddleware } from 'hono/factory';
import { draftCheck, type Library } from '../curriculum/library';
import type { Db } from '../db/client';
import type { Generator } from '../generation/generator';
import type { Vault } from '../generation/vault';
import type { Mailer } from '../mailer';
import type { Secrets } from '../secrets';
import type { Clips } from '../voice/clips';
import { familyStore, type SignedIn, type StoredDevice } from './store';

/** What making pictures with an AI model needs (ADR 0016). */
export interface PicturesDeps {
  /** The generator on the owner's key, or null when the owner has set none up. */
  owner: Generator | null;
  /** Whose model that is, by name, so that a guardian can be told where their words go. Null with no generator. */
  service: string | null;
  /** A generator on a family's own key. */
  withKey(provider: KeyProvider, key: string): Generator;
  /** The providers a family may bring a key for. */
  providers: readonly KeyProvider[];
  vault: Vault;
  /** Pictures one family may ask for in a day on the owner's key. */
  dailyCap: number;
  /** Pictures all families together may ask for in a day on the owner's key. */
  dailyCeiling: number;
}

export interface FamilyDeps {
  db: Db;
  pictures: PicturesDeps;
  /** Where the sound of a guardian's recorded voice is kept (ADR 0017). */
  clips: Clips;
  mailer: Mailer;
  secrets: Secrets;
  library: Library;
  /** The time, in milliseconds. Passed in so tests can move it. */
  now: () => number;
  /** False only where the app is served without TLS on a developer's machine. */
  secureCookies: boolean;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** Tablets that may be waiting for their code at once. Beyond this, a new one is asked to try again later. */
const PAIRINGS_AT_ONCE = 200;

type Env = { Variables: { who: SignedIn; device: StoredDevice } };

/**
 * Guardians, their family's work, and the family's tablets (ADR 0015).
 * Every rule is the domain's; this file reads requests, asks the domain,
 * and writes what it decided.
 */
export function familyRoutes({ db, mailer, secrets, library, now, secureCookies, pictures, clips }: FamilyDeps) {
  const store = familyStore(db);
  const app = new Hono<Env>();
  const cookie = secureCookies ? '__Host-sb' : 'sb';
  const cookieOptions = { httpOnly: true, secure: secureCookies, sameSite: 'Lax', path: '/' } as const;

  const body = async (c: Context): Promise<Record<string, unknown>> => {
    const parsed: unknown = await c.req.json().catch(() => null);
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  };
  const codeHash = (email: string, code: string) => secrets.hash('code', `${email}\n${code}`);

  /** The signed-in guardian, from the session cookie. */
  const guardian = createMiddleware<Env>(async (c, next) => {
    const token = getCookie(c, cookie);
    const who = token ? await store.signedIn(secrets.hash('session', token)) : null;
    if (!who || sessionState(who, now()) !== 'good') return c.json({ error: 'signed-out' }, 401);
    c.set('who', who);
    return next();
  });

  /** A paired tablet, from its token. */
  const tablet = createMiddleware<Env>(async (c, next) => {
    const token = /^Bearer (.+)$/.exec(c.req.header('authorization') ?? '')?.[1];
    const device = token ? await store.device(secrets.hash('device', token)) : null;
    // One answer for "never paired" and "no longer paired": either way the tablet holds nothing of this family any more.
    if (!device) return c.json({ error: 'revoked' }, 401);
    c.set('device', device);
    return next();
  });

  /** The family's stored work, read through the domain's validators like anything else that was stored. */
  async function work(familyId: string) {
    const stored = await store.family(familyId);
    const preparations: Preparation[] = [];
    for (const raw of stored?.preparations ?? []) {
      const lesson = library.find((raw as { lessonId?: string } | null)?.lessonId ?? '');
      const read = lesson && readPreparation(raw, draftCheck(lesson));
      if (read) preparations.push(read);
    }
    return {
      child: sanitizeChildSettings(stored?.child),
      interest: sanitizeInterest(stored?.interest),
      currentLesson: stored?.currentLesson ?? null,
      preparations,
      sent: readLessonPackage(stored?.sent),
      voice: readVoice(stored?.voice),
    };
  }

  /** Seals a lesson for the child, or says why it cannot be. Nothing unapproved gets past `buildLessonPackage`. */
  function seal(lessonId: string, preparation: Preparation | undefined, child: ChildSettings | null, voice: readonly VoiceClip[]): { ok: true; package: LessonPackage } | { ok: false; reason: string } {
    const lesson = library.find(lessonId);
    if (!lesson) return { ok: false, reason: 'no-such-lesson' };
    if (!child) return { ok: false, reason: 'no-child' };
    if (!preparation) return { ok: false, reason: 'not-prepared' };
    return buildLessonPackage({ row: lesson.row, book: lesson.bookTitle, object: lesson.object, draft: preparation.draft, approval: preparation.approval, child, voice });
  }

  /**
   * A lesson already sent is sealed again with the child's settings and the
   * family's clips as they are now. It is not sent again: the tablets take
   * the new package the next time they ask.
   */
  async function resealSent(familyId: string): Promise<void> {
    const { sent, preparations, child, voice } = await work(familyId);
    if (!sent) return;
    const again = seal(
      sent.lesson.id,
      preparations.find((preparation) => preparation.lessonId === sent.lesson.id),
      child,
      voice,
    );
    if (again.ok && again.package.id !== sent.id) await store.resealSent(familyId, again.package);
  }

  // Signing in

  app.post('/auth/code', async (c) => {
    const email = readEmail((await body(c)).email);
    if (!email) return c.json({ error: 'bad-email' }, 400);
    const at = now();
    const window = SEND_WINDOW_MINUTES * MINUTE;
    if (!maySendCode(await store.sendsSince(email, at - window), at)) return c.json({ error: 'too-many' }, 429);
    const code = secrets.code();
    await store.keepCode(email, codeHash(email, code), issueCode(at), at, at - window);
    try {
      await mailer.sendCode(email, code);
    } catch {
      // The reason may name the address; it stays out of the log.
      console.error('a sign-in code could not be sent');
      return c.json({ error: 'mail' }, 503);
    }
    // The same answer whether or not this address has an account.
    return c.body(null, 204);
  });

  app.post('/auth/session', async (c) => {
    const sent = await body(c);
    const email = readEmail(sent.email);
    const code = readCode(sent.code);
    if (!email) return c.json({ error: 'bad-email' }, 400);
    if (!code) return c.json({ error: 'wrong' }, 401);
    const at = now();
    const record = await store.takeTry(email, at);
    if (!record) {
      await store.dropCode(email);
      return c.json({ error: 'expired' }, 401);
    }
    const { verdict } = judgeCode(record, secrets.same(record.codeHash, codeHash(email, code)), at);
    if (verdict === 'wrong') return c.json({ error: 'wrong' }, 401);
    await store.dropCode(email);
    if (verdict !== 'right') return c.json({ error: 'expired' }, 401);

    const who = await store.guardianFor(email);
    const token = secrets.token();
    await store.startSession(secrets.hash('session', token), who.guardianId, startSession(at).expiresAt, at);
    setCookie(c, cookie, token, { ...cookieOptions, maxAge: SESSION_DAYS * 24 * 60 * 60 });
    return c.json({ email, isNew: who.isNew });
  });

  app.get('/auth/me', guardian, (c) => c.json({ email: c.var.who.email }));

  app.delete('/auth/session', async (c) => {
    const token = getCookie(c, cookie);
    if (token) await store.endSession(secrets.hash('session', token));
    deleteCookie(c, cookie, cookieOptions);
    return c.body(null, 204);
  });

  // The family's work

  app.get('/family', guardian, async (c) => {
    const { familyId } = c.var.who;
    const { sent, ...rest } = await work(familyId);
    const devices = await store.devices(familyId);
    return c.json({
      ...rest,
      sent: sent && { packageId: sent.id, lessonId: sent.lesson.id },
      devices: devices.map((device) => ({ id: device.id, hasSent: sent !== null && device.holds === sent.id })),
    });
  });

  app.put('/family/child', guardian, async (c) => {
    const child = sanitizeChildSettings((await body(c)).child);
    if (!child) return c.json({ error: 'bad-child' }, 400);
    const { familyId } = c.var.who;
    await store.keepChild(familyId, child);
    await resealSent(familyId);
    return c.json({ child });
  });

  app.put('/family/interest', guardian, async (c) => {
    const interest = sanitizeInterest((await body(c)).interest);
    if (!interest) return c.json({ error: 'bad-interest' }, 400);
    await store.keepInterest(c.var.who.familyId, interest);
    return c.json({ interest });
  });

  app.put('/family/preparations/:lessonId', guardian, async (c) => {
    const lesson = library.find(c.req.param('lessonId'));
    if (!lesson) return c.json({ error: 'no-such-lesson' }, 404);
    const { familyId } = c.var.who;
    const check = draftCheck(lesson);
    const before = readPreparation(await store.preparation(familyId, lesson.lesson.id), check);
    // An approval is only ever the server's own stamp; it survives only if the picture and its words did not change.
    const preparation = readPreparation({ lessonId: lesson.lesson.id, draft: (await body(c)).draft, approval: before?.approval ?? null }, check);
    if (!preparation) return c.json({ error: 'bad-draft' }, 400);
    await store.keepPreparation(familyId, lesson.lesson.id, preparation);
    return c.json({ preparation });
  });

  app.post('/family/preparations/:lessonId/approval', guardian, async (c) => {
    const lesson = library.find(c.req.param('lessonId'));
    if (!lesson) return c.json({ error: 'no-such-lesson' }, 404);
    const { familyId } = c.var.who;
    const before = readPreparation(await store.preparation(familyId, lesson.lesson.id), draftCheck(lesson));
    if (!before) return c.json({ error: 'not-prepared' }, 409);
    const preparation = approvePreparation(before, new Date(now()).toISOString());
    await store.keepPreparation(familyId, lesson.lesson.id, preparation);
    return c.json({ preparation });
  });

  app.post('/family/sent', guardian, async (c) => {
    const { lessonId } = await body(c);
    const { familyId } = c.var.who;
    const { child, preparations, voice } = await work(familyId);
    const sealed = seal(
      typeof lessonId === 'string' ? lessonId : '',
      preparations.find((preparation) => preparation.lessonId === lessonId),
      child,
      voice,
    );
    if (!sealed.ok) return c.json({ error: sealed.reason }, sealed.reason === 'no-such-lesson' ? 404 : 409);
    await store.keepSent(familyId, sealed.package.lesson.id, sealed.package, now());
    return c.json({ packageId: sealed.package.id, lessonId: sealed.package.lesson.id });
  });

  // The guardian's recorded voice (ADR 0017)

  const FINGERPRINT = /^[0-9a-f]{64}$/;
  /** A sound goes out as a file to be saved, whatever is in it: a browser never shows it as a page. */
  const soundHeaders = { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };

  /** The sound of one of this family's clips, or null. Only a fingerprint the family's own rows name is ever looked up. */
  async function soundOf(familyId: string, clip: string): Promise<Uint8Array | null> {
    if (!FINGERPRINT.test(clip)) return null;
    const { voice } = await work(familyId);
    return voice.some((one) => one.clip === clip) ? clips.read(familyId, clip) : null;
  }

  /** Deletes a sound nothing of the family names any more. */
  async function dropUnused(familyId: string, clip: string | undefined): Promise<void> {
    if (!clip) return;
    const { voice } = await work(familyId);
    if (!voice.some((one) => one.clip === clip)) await clips.forget(familyId, clip);
  }

  app.put('/family/voice/:kind/:text', guardian, async (c) => {
    const item = voiceItem(c.req.param('kind'), c.req.param('text'));
    if (!item) return c.json({ error: 'bad-item' }, 400);
    const type = readClipType(c.req.header('content-type'));
    if (!type) return c.json({ error: 'bad-type' }, 415);
    const sound = new Uint8Array(await c.req.arrayBuffer());
    // What the file says it is counts for nothing until it also begins like one.
    if (sound.length > CLIP_MAX_BYTES) return c.json({ error: 'too-large' }, 413);
    if (sound.length === 0 || !clipLooksRight(type, sound)) return c.json({ error: 'bad-sound' }, 400);

    const { familyId } = c.var.who;
    const { voice } = await work(familyId);
    const before = voice.find((one) => one.key === item.key);
    if (!before && voice.length >= VOICE_CLIPS_AT_MOST) return c.json({ error: 'full' }, 409);
    const clip: VoiceClip = { ...item, clip: clips.fingerprint(sound), type, size: sound.length };
    try {
      // The sound first: a row never names a sound that is not there.
      await clips.keep(familyId, clip.clip, sound);
      await store.keepClip(familyId, clip);
      await dropUnused(familyId, before?.clip);
    } catch {
      console.error('a voice clip could not be stored');
      return c.json({ error: 'storage' }, 503);
    }
    await resealSent(familyId);
    return c.json({ clip });
  });

  app.delete('/family/voice/:kind/:text', guardian, async (c) => {
    const item = voiceItem(c.req.param('kind'), c.req.param('text'));
    if (!item) return c.json({ error: 'bad-item' }, 400);
    const { familyId } = c.var.who;
    const before = (await work(familyId)).voice.find((one) => one.key === item.key);
    await store.forgetClip(familyId, item.key);
    await resealSent(familyId);
    try {
      await dropUnused(familyId, before?.clip);
    } catch {
      console.error('a voice clip could not be deleted from the object store');
      return c.json({ error: 'storage' }, 503);
    }
    return c.body(null, 204);
  });

  app.get('/family/voice/:clip', guardian, async (c) => {
    const sound = await soundOf(c.var.who.familyId, c.req.param('clip')).catch(() => null);
    return sound ? c.body(Uint8Array.from(sound), 200, soundHeaders) : c.json({ error: 'no-such-clip' }, 404);
  });

  // Pictures made by an AI model (ADR 0016)

  /** Families a picture is being made for right now. One at a time each: a second tap does not pay for a second picture. */
  const making = new Set<string>();
  const dayBefore = (at: number) => at - GENERATION_WINDOW_HOURS * HOUR;

  /** The family's own key as the guardian may see it: whose it is and how it ends. */
  async function ownKey(familyId: string) {
    const kept = await store.aiKey(familyId);
    const provider = readKeyProvider(kept?.provider);
    return kept && provider ? { provider, ending: kept.ending, sealed: kept.sealed } : null;
  }

  app.get('/family/ai', guardian, async (c) => {
    const { familyId } = c.var.who;
    const own = await ownKey(familyId);
    // Who would be asked: the family's own provider if it brought a key, otherwise the owner's.
    const shown = { ownKey: own && { provider: own.provider, ending: own.ending }, providers: pictures.providers, service: own ? own.provider : pictures.service };
    // With its own key a family has no allowance to count; with no key anywhere there is nothing to allow.
    if (own || !pictures.owner) return c.json({ ready: own !== null, ...shown, cap: null, left: null, nextAt: null });
    const at = now();
    const allowance = generationsLeft(await store.generationsSince(familyId, dayBefore(at)), at, pictures.dailyCap);
    return c.json({ ready: true, ...shown, cap: pictures.dailyCap, ...allowance });
  });

  app.put('/family/ai/key', guardian, async (c) => {
    const sent = await body(c);
    const provider = readKeyProvider(sent.provider);
    if (!provider || !pictures.providers.includes(provider)) return c.json({ error: 'bad-provider' }, 400);
    const key = readProviderKey(sent.key);
    if (!key) return c.json({ error: 'bad-key' }, 400);
    const { familyId } = c.var.who;
    const ending = keyEnding(key);
    await store.keepAiKey(familyId, provider, pictures.vault.seal(familyId, key), ending);
    // The key goes in and never comes out: only whose it is and how it ends.
    return c.json({ ownKey: { provider, ending } });
  });

  app.delete('/family/ai/key', guardian, async (c) => {
    await store.forgetAiKey(c.var.who.familyId);
    return c.body(null, 204);
  });

  app.post('/family/preparations/:lessonId/generation', guardian, async (c) => {
    const lesson = library.find(c.req.param('lessonId'));
    if (!lesson) return c.json({ error: 'no-such-lesson' }, 404);
    // Only the word, the interest and the colour names go to a model. The child and the family are not in the request at all.
    const request = generationRequest(lesson.lesson, lesson.object, (await body(c)).interest);
    if (!request) return c.json({ error: 'bad-interest' }, 400);
    const { familyId } = c.var.who;
    if (making.has(familyId)) return c.json({ error: 'in-progress' }, 409);
    making.add(familyId);
    try {
      const at = now();
      const own = await ownKey(familyId);
      let generator: Generator;
      let counted: string | null = null;
      let left: number | null = null;
      if (own) {
        const key = pictures.vault.open(familyId, own.sealed);
        if (!key) return c.json({ error: 'own-key' }, 409);
        generator = pictures.withKey(own.provider, key);
      } else {
        if (!pictures.owner) return c.json({ error: 'not-set-up' }, 503);
        const allowance = generationsLeft(await store.generationsSince(familyId, dayBefore(at)), at, pictures.dailyCap);
        if (allowance.left === 0) return c.json({ error: 'allowance', nextAt: allowance.nextAt }, 429);
        if ((await store.generationsByAll(dayBefore(at))) >= pictures.dailyCeiling) return c.json({ error: 'full' }, 503);
        counted = await store.countGeneration(familyId, at, dayBefore(at));
        left = allowance.left - 1;
        generator = pictures.owner;
      }

      const stopped = c.req.raw.signal;
      const answer = await generator.generate(request, stopped);
      if (!answer.ok) {
        const { why } = answer;
        // What the provider never made is not taken from the family's allowance.
        if (counted && (why === 'key' || why === 'busy' || why === 'unavailable')) await store.uncountGeneration(counted);
        if (why === 'refused') return c.json({ error: 'declined' }, 422);
        if (why === 'unreadable') return c.json({ error: 'unreadable' }, 502);
        if (why === 'stopped') return c.json({ error: 'stopped' }, 408);
        if (why === 'key' && own) return c.json({ error: 'own-key' }, 409);
        if (why === 'key') console.error('the owner’s provider key was not accepted');
        return c.json({ error: 'unavailable' }, 503);
      }

      // The answer is a model's text. It becomes a picture only if the domain accepts all of it.
      const result = draftFromGeneration(answer.output, draftCheck(lesson), request.interest);
      if (!result.ok) return result.problem === 'declined' ? c.json({ error: 'declined' }, 422) : c.json({ error: 'unreadable' }, 502);
      if (stopped.aborted) return c.json({ error: 'stopped' }, 408);

      // Nobody has approved it: `prepare` starts it without an approval, whatever stood there before.
      const preparation = prepare(result.draft);
      await store.keepGenerated(familyId, lesson.lesson.id, preparation, request.interest);
      return c.json({ preparation, left });
    } finally {
      making.delete(familyId);
    }
  });

  // Tablets, from the guardian's side

  app.post('/family/devices', guardian, async (c) => {
    const code = readCode((await body(c)).code);
    if (!code) return c.json({ error: 'bad-code' }, 400);
    const { guardianId, familyId } = c.var.who;
    const at = now();
    const window = PAIRING_TRY_MINUTES * MINUTE;
    if (!mayTryPairing(await store.triesSince(guardianId, at - window), at)) return c.json({ error: 'too-many' }, 429);
    const claimed = await store.claimPairing(guardianId, familyId, code, at, at - window);
    return claimed ? c.body(null, 204) : c.json({ error: 'no-such-code' }, 404);
  });

  app.delete('/family/devices/:id', guardian, async (c) => {
    const id = c.req.param('id');
    const gone = UUID.test(id) && (await store.forgetDevice(c.var.who.familyId, id));
    return gone ? c.body(null, 204) : c.json({ error: 'no-such-device' }, 404);
  });

  // Leaving with everything, or leaving nothing behind

  app.get('/family/export', guardian, async (c) => {
    const { familyId } = c.var.who;
    const { sent, voice, ...rest } = await work(familyId);
    const devices = await store.devices(familyId);
    const own = await ownKey(familyId);
    // Every clip with its sound, so that the file is the whole of what the family holds.
    const recorded = [];
    for (const { kind, text, type, clip } of voice) {
      const sound = await clips.read(familyId, clip).catch(() => null);
      if (sound) recorded.push({ kind, text, type, sound: Buffer.from(sound).toString('base64') });
    }
    c.header('Content-Disposition', 'attachment; filename="mikres-gefyres.json"');
    return c.json({
      exportedAt: new Date(now()).toISOString(),
      guardians: (await store.guardianEmails(familyId)).map((email) => ({ email })),
      ...rest,
      sent,
      tablets: devices.map((device) => ({ pairedAt: new Date(device.pairedAt).toISOString() })),
      voice: recorded,
      pictures: {
        ownKey: own && { provider: own.provider, ending: own.ending },
        askedAt: (await store.generationsSince(familyId, dayBefore(now()))).sort((a, b) => a - b).map((at) => new Date(at).toISOString()),
      },
    });
  });

  app.delete('/family', guardian, async (c) => {
    const { familyId } = c.var.who;
    // The sounds go first: a family is not gone while a recording of it is still kept somewhere.
    try {
      for (const { clip } of (await work(familyId)).voice) await clips.forget(familyId, clip);
    } catch {
      console.error('a family’s voice clips could not be deleted from the object store');
      return c.json({ error: 'storage' }, 503);
    }
    await store.forgetFamily(familyId);
    deleteCookie(c, cookie, cookieOptions);
    return c.body(null, 204);
  });

  // Tablets, from the tablet's side

  app.post('/pairings', async (c) => {
    const at = now();
    if ((await store.pairingsWaiting(at)) >= PAIRINGS_AT_ONCE) return c.json({ error: 'busy' }, 503);
    const secret = secrets.token();
    const pairing = startPairing(at);
    // A code already on another waiting tablet is drawn again.
    for (let draw = 0; draw < 5; draw += 1) {
      const code = secrets.code();
      const id = await store.startPairing(code, secrets.hash('pairing', secret), pairing, at);
      if (id) return c.json({ id, code, secret, expiresAt: pairing.expiresAt }, 201);
    }
    return c.json({ error: 'busy' }, 503);
  });

  app.post('/pairings/:id/collect', async (c) => {
    const id = c.req.param('id');
    const { secret } = await body(c);
    const pairing = UUID.test(id) ? await store.pairing(id) : null;
    // One answer for "no such pairing", "not yours" and "too late".
    if (!pairing || typeof secret !== 'string' || !secrets.same(pairing.secretHash, secrets.hash('pairing', secret))) return c.json({ error: 'expired' }, 410);
    const state = pairingState(pairing, now());
    if (state === 'waiting') return c.json({ state }, 202);
    if (state === 'expired' || pairing.familyId === null) {
      await store.endPairing(id);
      return c.json({ error: 'expired' }, 410);
    }
    const token = secrets.token();
    await store.finishPairing(id, pairing.familyId, secrets.hash('device', token));
    return c.json({ token });
  });

  app.get('/device/lesson', tablet, async (c) => {
    const { sent } = await work(c.var.device.familyId);
    return sent ? c.json({ package: sent }) : c.body(null, 204);
  });

  app.get('/device/voice/:clip', tablet, async (c) => {
    const sound = await soundOf(c.var.device.familyId, c.req.param('clip')).catch(() => null);
    return sound ? c.body(Uint8Array.from(sound), 200, soundHeaders) : c.json({ error: 'no-such-clip' }, 404);
  });

  app.put('/device/holds', tablet, async (c) => {
    const { packageId } = await body(c);
    if (typeof packageId !== 'string' || !/^[0-9a-f]{1,64}$/.test(packageId)) return c.json({ error: 'bad-package' }, 400);
    await store.deviceHolds(c.var.device.id, packageId);
    return c.body(null, 204);
  });

  return app;
}
