import { serve } from '@hono/node-server';
import pg from 'pg';
import { createApp } from './app';

const port = Number(process.env.PORT ?? 8787);
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('DATABASE_URL is not set');
  process.exit(1);
}

const pool = new pg.Pool({ connectionString: databaseUrl, max: 5, connectionTimeoutMillis: 2000 });
pool.on('error', (error) => console.error('database connection lost:', error.message));

const app = createApp({
  checkDatabase: async () => {
    try {
      await pool.query('select 1');
    } catch (error) {
      console.error('database check failed:', error instanceof Error ? error.message : error);
      throw error;
    }
  },
});

const server = serve({ fetch: app.fetch, port }, (info) => {
  console.log(`api listening on :${info.port}`);
});

function shutdown() {
  server.close(() => {
    void pool.end().finally(() => process.exit(0));
  });
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
