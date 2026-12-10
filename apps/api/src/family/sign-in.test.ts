import { beforeAll, describe, expect, it } from 'vitest';
import { codeSends, guardians, sessions, signInCodes } from '../db/schema';
import { testServer } from '../testing';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

let server: Awaited<ReturnType<typeof testServer>>;
beforeAll(async () => {
  server = await testServer();
});

/** A wrong code that is not the one in the mail. */
const wrongCode = (right: string | undefined) => (right === '000000' ? '111111' : '000000');

describe('signing in with a code sent by mail', () => {
  it('sends a six-digit code and keeps only its keyed hash', async () => {
    const guest = server.visitor();
    const response = await guest.post('/auth/code', { email: ' Maria@Example.gr ' });
    expect(response.status).toBe(204);
    const code = server.mailer.codeFor('maria@example.gr');
    expect(code).toMatch(/^[0-9]{6}$/);
    const [kept] = await server.db.select().from(signInCodes);
    expect(kept?.email).toBe('maria@example.gr');
    expect(kept?.codeHash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(kept)).not.toContain(code);
  });

  it('answers the same for an address with an account and one without, and makes no account until the code is typed', async () => {
    const guest = server.visitor();
    expect((await guest.post('/auth/code', { email: 'nobody@example.gr' })).status).toBe(204);
    expect(await server.db.select().from(guardians)).toHaveLength(0);
  });

  it('refuses something that is not an address, and sends nothing', async () => {
    const before = server.mailer.sent;
    for (const email of ['maria', 'maria@example.gr\nBcc: x@example.gr', '', 42, null]) {
      const response = await server.visitor().post('/auth/code', { email });
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: 'bad-email' });
    }
    expect(server.mailer.sent).toBe(before);
  });

  it('the right code signs the guardian in: a family is made, and a cookie scripts cannot read is set for this site only', async () => {
    const guardian = server.visitor();
    await guardian.post('/auth/code', { email: 'maria@example.gr' });
    const response = await guardian.post('/auth/session', { email: 'maria@example.gr', code: server.mailer.codeFor('maria@example.gr') });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ email: 'maria@example.gr', isNew: true });
    const cookie = response.headers.get('set-cookie') ?? '';
    expect(cookie).toMatch(/^__Host-sb=[\w-]{43};/);
    for (const part of ['HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/', `Max-Age=${30 * 24 * 60 * 60}`]) expect(cookie).toContain(part);
    expect(cookie).not.toContain('Domain');

    const me = await guardian.get('/auth/me');
    expect(await me.json()).toEqual({ email: 'maria@example.gr' });
    // The token itself is not in the database, only its hash.
    const token = /=([\w-]+);/.exec(cookie)?.[1] ?? '';
    const [session] = await server.db.select().from(sessions);
    expect(session?.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(await server.db.select().from(sessions))).not.toContain(token);
  });

  it('a code opens the door once', async () => {
    const guardian = server.visitor();
    await guardian.post('/auth/code', { email: 'once@example.gr' });
    const code = server.mailer.codeFor('once@example.gr');
    expect((await guardian.post('/auth/session', { email: 'once@example.gr', code })).status).toBe(200);
    const again = await server.visitor().post('/auth/session', { email: 'once@example.gr', code });
    expect(again.status).toBe(401);
    expect(await again.json()).toEqual({ error: 'expired' });
  });

  it('signing in again with the same address is the same guardian and the same family', async () => {
    const response = await server.visitor().signIn('maria@example.gr');
    expect(await response.json()).toEqual({ email: 'maria@example.gr', isNew: false });
    const known = await server.db.select().from(guardians);
    expect(known.filter((guardian) => guardian.email === 'maria@example.gr')).toHaveLength(1);
  });

  it('a wrong code signs nobody in, and after five of them even the right one is refused', async () => {
    const guest = server.visitor();
    await guest.post('/auth/code', { email: 'tries@example.gr' });
    const right = server.mailer.codeFor('tries@example.gr');
    for (let tries = 0; tries < 5; tries += 1) {
      const response = await guest.post('/auth/session', { email: 'tries@example.gr', code: wrongCode(right) });
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ error: 'wrong' });
      expect(guest.hasCookie()).toBe(false);
    }
    const late = await guest.post('/auth/session', { email: 'tries@example.gr', code: right });
    expect(late.status).toBe(401);
    expect(await late.json()).toEqual({ error: 'expired' });
    expect(await server.db.select().from(guardians)).not.toContainEqual(expect.objectContaining({ email: 'tries@example.gr' }));
  });

  it('wrong codes typed at the same moment each cost a try', async () => {
    const guest = server.visitor();
    await guest.post('/auth/code', { email: 'burst@example.gr' });
    const right = server.mailer.codeFor('burst@example.gr');
    const answers = await Promise.all(Array.from({ length: 12 }, () => server.visitor().post('/auth/session', { email: 'burst@example.gr', code: wrongCode(right) })));
    const bodies = await Promise.all(answers.map((answer) => answer.json() as Promise<{ error: string }>));
    expect(bodies.filter((body) => body.error === 'wrong')).toHaveLength(5);
    expect(bodies.filter((body) => body.error === 'expired')).toHaveLength(7);
  });

  it('a code is refused after ten minutes', async () => {
    const guest = server.visitor();
    await guest.post('/auth/code', { email: 'late@example.gr' });
    server.clock.now += 10 * MINUTE;
    const response = await guest.post('/auth/session', { email: 'late@example.gr', code: server.mailer.codeFor('late@example.gr') });
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'expired' });
  });

  it('an address that asked for a code and never typed it is not kept once the code has run out', async () => {
    await server.visitor().post('/auth/code', { email: 'gone@example.gr' });
    server.clock.now += 16 * MINUTE;
    await server.visitor().post('/auth/code', { email: 'next@example.gr' });
    const kept = JSON.stringify([await server.db.select().from(signInCodes), await server.db.select().from(codeSends)]);
    expect(kept).toContain('next@example.gr');
    expect(kept).not.toContain('gone@example.gr');
  });

  it('a code typed with a space in the middle is the same code; one that is not six digits costs no try', async () => {
    const guest = server.visitor();
    await guest.post('/auth/code', { email: 'spaces@example.gr' });
    const code = server.mailer.codeFor('spaces@example.gr') ?? '';
    for (const typed of ['12345', 'abcdef', '', null]) expect((await guest.post('/auth/session', { email: 'spaces@example.gr', code: typed })).status).toBe(401);
    const [kept] = (await server.db.select().from(signInCodes)).filter((row) => row.email === 'spaces@example.gr');
    expect(kept?.triesLeft).toBe(5);
    expect((await guest.post('/auth/session', { email: 'spaces@example.gr', code: `${code.slice(0, 3)} ${code.slice(3)}` })).status).toBe(200);
  });

  it('sends at most three codes to one address in fifteen minutes, and a new code replaces the old one', async () => {
    const guest = server.visitor();
    const email = 'often@example.gr';
    await guest.post('/auth/code', { email });
    const first = server.mailer.codeFor(email);
    server.clock.now += MINUTE;
    await guest.post('/auth/code', { email });
    server.clock.now += MINUTE;
    expect((await guest.post('/auth/code', { email })).status).toBe(204);
    const fourth = await guest.post('/auth/code', { email });
    expect(fourth.status).toBe(429);
    expect(await fourth.json()).toEqual({ error: 'too-many' });
    expect((await server.db.select().from(signInCodes)).filter((row) => row.email === email)).toHaveLength(1);

    const latest = server.mailer.codeFor(email);
    if (first !== latest) expect((await server.visitor().post('/auth/session', { email, code: first })).status).toBe(401);
    server.clock.now += 15 * MINUTE;
    expect((await guest.post('/auth/code', { email })).status).toBe(204);
    // Notes of codes sent longer ago than that are not kept.
    expect((await server.db.select().from(codeSends)).every((row) => row.sentAt.getTime() >= server.clock.now - 15 * MINUTE)).toBe(true);
  });

  it('says so when the mail cannot be sent, without writing the address anywhere', async () => {
    const send = server.mailer.sendCode;
    server.mailer.sendCode = () => Promise.reject(new Error('550 mailbox unavailable: down@example.gr'));
    const lines: string[] = [];
    const error = console.error;
    console.error = (...parts: unknown[]) => void lines.push(parts.join(' '));
    try {
      const response = await server.visitor().post('/auth/code', { email: 'down@example.gr' });
      expect(response.status).toBe(503);
      expect(await response.text()).toBe('{"error":"mail"}');
    } finally {
      console.error = error;
      server.mailer.sendCode = send;
    }
    expect(lines.join('\n')).not.toContain('down@example.gr');
  });
});

describe('a session', () => {
  it('ends when the guardian signs out, on the server and in the browser', async () => {
    const guardian = server.visitor();
    await guardian.signIn('out@example.gr');
    expect((await guardian.get('/auth/me')).status).toBe(200);
    const response = await guardian.delete('/auth/session');
    expect(response.status).toBe(204);
    expect(response.headers.get('set-cookie')).toMatch(/^__Host-sb=;.*Max-Age=0/);
    expect(guardian.hasCookie()).toBe(false);
    expect((await guardian.get('/auth/me')).status).toBe(401);
  });

  it('a cookie kept from before signing out opens nothing', async () => {
    const guardian = server.visitor();
    const signedIn = await guardian.signIn('copy@example.gr');
    const cookie = (signedIn.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    await guardian.delete('/auth/session');
    const response = await server.app.request('/auth/me', { headers: { cookie } });
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'signed-out' });
  });

  it('is over after thirty days', async () => {
    const guardian = server.visitor();
    await guardian.signIn('month@example.gr');
    server.clock.now += 30 * DAY - MINUTE;
    expect((await guardian.get('/auth/me')).status).toBe(200);
    server.clock.now += MINUTE;
    expect((await guardian.get('/auth/me')).status).toBe(401);
  });

  it('nothing of the family is answered without one', async () => {
    const guest = server.visitor();
    for (const path of ['/auth/me', '/family', '/family/export']) expect((await guest.get(path)).status).toBe(401);
    expect((await guest.put('/family/child', { child: {} })).status).toBe(401);
    expect((await guest.post('/family/sent', { lessonId: 'papi' })).status).toBe(401);
    expect((await guest.delete('/family')).status).toBe(401);
    expect((await server.app.request('/family', { headers: { cookie: '__Host-sb=not-a-session' } })).status).toBe(401);
  });
});

describe('a request that changes something', () => {
  it('is refused when the browser says it comes from another site', async () => {
    for (const from of ['cross-site', 'same-site', 'none']) {
      const response = await server.visitor().post('/auth/code', { email: 'maria@example.gr' }, { 'sec-fetch-site': from });
      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({ error: 'elsewhere' });
    }
    expect((await server.visitor().post('/auth/code', { email: 'elsewhere@example.gr' }, { 'sec-fetch-site': 'same-origin' })).status).toBe(204);
  });

  it('is refused when it is not JSON, which is what a form on another site would send', async () => {
    const response = await server.app.request('/auth/code', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'email=maria@example.gr' });
    expect(response.status).toBe(415);
    const plain = await server.app.request('/auth/code', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: '{"email":"maria@example.gr"}' });
    expect(plain.status).toBe(415);
  });

  it('is refused when it is larger than anything the app sends', async () => {
    const response = await server.visitor().post('/auth/code', { email: 'maria@example.gr', padding: 'x'.repeat(300_000) });
    expect(response.status).toBe(413);
  });
});
