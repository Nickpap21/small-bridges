import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { fakeGenerator } from './generation/fake';
import type { Generator } from './generation/generator';
import { testServer } from './testing';

/**
 * The API for the app's end-to-end tests: the real routes on a database
 * inside this process, with mail kept in memory. One extra address lets a
 * test read the code a guardian would find in their mail. It is never part
 * of the built server, which starts from `server.ts`.
 */
const port = Number(process.env.PORT ?? 8788);

/**
 * The stand-in generator, with interests that make it misbehave on purpose,
 * so that a browser test can open each state of the guardian's pages. A real
 * model is never asked.
 */
function stagedGenerator(): Generator {
  const fake = fakeGenerator();
  return {
    generate(request, signal) {
      const about = (word: string) => request.interest.includes(word);
      if (about('ηφαίστεια')) return Promise.resolve({ ok: false, why: 'refused' });
      if (about('χαλασμένα')) return Promise.resolve({ ok: true, output: { fits: true, sentence: '<b>όχι</b>' } });
      if (about('βλάβη')) return Promise.resolve({ ok: false, why: 'unavailable' });
      // Never answers; ends only when whoever asked stops waiting.
      if (about('αργά')) return new Promise((resolve) => signal.addEventListener('abort', () => resolve({ ok: false, why: 'stopped' })));
      return fake.generate(request, signal);
    },
  };
}
const staged = stagedGenerator();
/** A family's key that ends in «wrong» is one the provider does not take. */
const withKey = (_provider: string, key: string): Generator => (key.endsWith('wrong') ? { generate: () => Promise.resolve({ ok: false, why: 'key' }) } : staged);

void testServer({ owner: staged, service: 'fake', withKey, dailyCap: 3, dailyCeiling: 100_000 }).then(({ app, mailer, clock }) => {
  const now = () => {
    clock.now = Date.now();
  };
  const outer = new Hono();
  outer.use(async (_c, next) => {
    now();
    await next();
  });
  outer.get('/__test/code', (c) => {
    const code = mailer.codeFor((c.req.query('email') ?? '').toLowerCase());
    return code ? c.json({ code }) : c.json({ error: 'no-mail' }, 404);
  });
  outer.route('/', app);
  serve({ fetch: outer.fetch, port, hostname: '127.0.0.1' }, () => console.log(`test api listening on :${port}`));
});
