import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';

export interface AppDeps {
  /** Resolves when the database answers; rejects when it does not. */
  checkDatabase: () => Promise<void>;
}

/**
 * The HTTP app, without a network socket or a real database, so tests can
 * call it directly. `server.ts` gives it both.
 */
export function createApp({ checkDatabase }: AppDeps) {
  const app = new Hono();

  app.use(secureHeaders());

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

  return app;
}
