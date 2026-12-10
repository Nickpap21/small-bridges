import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { testServer } from './testing';

/**
 * The API for the app's end-to-end tests: the real routes on a database
 * inside this process, with mail kept in memory. One extra address lets a
 * test read the code a guardian would find in their mail. It is never part
 * of the built server, which starts from `server.ts`.
 */
const port = Number(process.env.PORT ?? 8788);

void testServer().then(({ app, mailer, clock }) => {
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
