import { CLIP_MAX_BYTES, readClipType } from '@small-bridges/domain';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { secureHeaders } from 'hono/secure-headers';
import { familyRoutes, type FamilyDeps } from './family/routes';

export interface AppDeps {
  /** Resolves when the database answers; rejects when it does not. */
  checkDatabase: () => Promise<void>;
  /** What the family's routes need. Left out only where a test is about the two health routes. */
  family?: FamilyDeps;
}

/** The largest request the server reads. A picture with its words is a few thousand characters; a voice clip is the largest thing sent. */
const LARGEST_REQUEST = Math.max(256 * 1024, CLIP_MAX_BYTES);

/**
 * The HTTP app, without a network socket or a real database, so tests can
 * call it directly. `server.ts` gives it both.
 */
export function createApp({ checkDatabase, family }: AppDeps) {
  const app = new Hono();

  app.use(secureHeaders());
  app.use(bodyLimit({ maxSize: LARGEST_REQUEST, onError: (c) => c.json({ error: 'too-large' }, 413) }));

  /**
   * A request that changes something must come from the app's own pages
   * (ADR 0015). A browser says where a request comes from; anything it marks
   * as coming from another site is refused. And what is sent must be JSON
   * or a sound file a recorder made (ADR 0017): neither is something a page
   * of another site can send without asking first.
   */
  app.use(async (c, next) => {
    const { method } = c.req;
    if (method === 'GET' || method === 'HEAD') return next();
    const from = c.req.header('sec-fetch-site');
    if (from !== undefined && from !== 'same-origin') return c.json({ error: 'elsewhere' }, 403);
    const kind = c.req.header('content-type') ?? '';
    if (method !== 'DELETE' && !/^application\/json\b/i.test(kind) && !readClipType(kind)) return c.json({ error: 'not-json' }, 415);
    return next();
  });

  // What went wrong may hold an address or a name; only its kind is written down.
  app.onError((error, c) => {
    console.error(`request failed: ${c.req.method} ${c.req.path} (${error instanceof Error ? error.name : 'unknown'})`);
    return c.json({ error: 'server' }, 500);
  });

  /** Is the process up? Used by the container's health check; touches nothing else. */
  app.get('/health', (c) => c.json({ status: 'ok' }));

  /** Can it do its job? Used before sending traffic; needs the database. */
  app.get('/ready', async (c) => {
    try {
      await checkDatabase();
      return c.json({ status: 'ready' });
    } catch {
      // The reason stays in the server log; a caller only learns "not yet".
      return c.json({ status: 'not-ready' }, 503);
    }
  });

  if (family) app.route('/', familyRoutes(family));

  return app;
}
