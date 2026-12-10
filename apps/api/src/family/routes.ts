import {
  PAIRING_TRY_MINUTES,
  SEND_WINDOW_MINUTES,
  SESSION_DAYS,
  approvePreparation,
  buildLessonPackage,
  issueCode,
  judgeCode,
  maySendCode,
  mayTryPairing,
  pairingState,
  readCode,
  readEmail,
  readLessonPackage,
  readPreparation,
  sanitizeChildSettings,
  sanitizeInterest,
  sessionState,
  startPairing,
  startSession,
  type ChildSettings,
  type LessonPackage,
  type Preparation,
} from '@small-bridges/domain';
import { Hono, type Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { createMiddleware } from 'hono/factory';
import { draftCheck, type Library } from '../curriculum/library';
import type { Db } from '../db/client';
import type { Mailer } from '../mailer';
import type { Secrets } from '../secrets';
import { familyStore, type SignedIn, type StoredDevice } from './store';

export interface FamilyDeps {
  db: Db;
  mailer: Mailer;
  secrets: Secrets;
  library: Library;
  /** The time, in milliseconds. Passed in so tests can move it. */
  now: () => number;
  /** False only where the app is served without TLS on a developer's machine. */
  secureCookies: boolean;
}

const MINUTE = 60_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** Tablets that may be waiting for their code at once. Beyond this, a new one is asked to try again later. */
const PAIRINGS_AT_ONCE = 200;

type Env = { Variables: { who: SignedIn; device: StoredDevice } };

/**
 * Guardians, their family's work, and the family's tablets (ADR 0015).
 * Every rule is the domain's; this file reads requests, asks the domain,
 * and writes what it decided.
 */
export function familyRoutes({ db, mailer, secrets, library, now, secureCookies }: FamilyDeps) {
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
    };
  }

  /** Seals a lesson for the child, or says why it cannot be. Nothing unapproved gets past `buildLessonPackage`. */
  function seal(lessonId: string, preparation: Preparation | undefined, child: ChildSettings | null): { ok: true; package: LessonPackage } | { ok: false; reason: string } {
    const lesson = library.find(lessonId);
    if (!lesson) return { ok: false, reason: 'no-such-lesson' };
    if (!child) return { ok: false, reason: 'no-child' };
    if (!preparation) return { ok: false, reason: 'not-prepared' };
    return buildLessonPackage({ row: lesson.row, book: lesson.bookTitle, object: lesson.object, draft: preparation.draft, approval: preparation.approval, child });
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
    // A lesson already sent is sealed again with the child's settings as they are now.
    const { sent, preparations } = await work(familyId);
    if (sent) {
      const again = seal(
        sent.lesson.id,
        preparations.find((preparation) => preparation.lessonId === sent.lesson.id),
        child,
      );
      if (again.ok) await store.resealSent(familyId, again.package);
    }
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
    const { child, preparations } = await work(familyId);
    const sealed = seal(
      typeof lessonId === 'string' ? lessonId : '',
      preparations.find((preparation) => preparation.lessonId === lessonId),
      child,
    );
    if (!sealed.ok) return c.json({ error: sealed.reason }, sealed.reason === 'no-such-lesson' ? 404 : 409);
    await store.keepSent(familyId, sealed.package.lesson.id, sealed.package, now());
    return c.json({ packageId: sealed.package.id, lessonId: sealed.package.lesson.id });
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
    const { sent, ...rest } = await work(familyId);
    const devices = await store.devices(familyId);
    c.header('Content-Disposition', 'attachment; filename="mikres-gefyres.json"');
    return c.json({
      exportedAt: new Date(now()).toISOString(),
      guardians: (await store.guardianEmails(familyId)).map((email) => ({ email })),
      ...rest,
      sent,
      tablets: devices.map((device) => ({ pairedAt: new Date(device.pairedAt).toISOString() })),
    });
  });

  app.delete('/family', guardian, async (c) => {
    await store.forgetFamily(c.var.who.familyId);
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

  app.put('/device/holds', tablet, async (c) => {
    const { packageId } = await body(c);
    if (typeof packageId !== 'string' || !/^[0-9a-f]{1,64}$/.test(packageId)) return c.json({ error: 'bad-package' }, 400);
    await store.deviceHolds(c.var.device.id, packageId);
    return c.body(null, 204);
  });

  return app;
}
