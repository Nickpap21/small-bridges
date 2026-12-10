import { randomBytes } from 'node:crypto';
import { serve } from '@hono/node-server';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { createApp } from './app';
import { loadLibrary } from './curriculum/library';
import * as schema from './db/schema';
import { picturesFrom } from './generation/setup';
import { createVault } from './generation/vault';
import { consoleMailer, smtpMailer, type Mailer } from './mailer';
import { SECRET_KEY_LENGTH, createSecrets } from './secrets';
import { createClips } from './voice/clips';
import { memoryObjects, objectsFrom, type ObjectStore } from './voice/objects';

/** Stops the server before it starts, with one line that says what is missing and nothing secret. */
function refuse(why: string): never {
  console.error(why);
  process.exit(1);
}

const production = process.env.NODE_ENV === 'production';
const port = Number(process.env.PORT ?? 8787);
const databaseUrl = process.env.DATABASE_URL ?? refuse('DATABASE_URL is not set');
// On a developer's machine a key is made for this run; everyone is signed out when the server restarts. A real server must be given one.
const secretKey = process.env.SECRET_KEY ?? (production ? '' : randomBytes(SECRET_KEY_LENGTH).toString('base64url'));
if (secretKey.length < SECRET_KEY_LENGTH) refuse(`SECRET_KEY must be at least ${SECRET_KEY_LENGTH} characters`);

function chooseMailer(): Mailer {
  const { SMTP_URL: url, MAIL_FROM: from } = process.env;
  if (url && from) return smtpMailer(url, from);
  // On a developer's machine codes are written to the terminal. A real server must send them.
  if (production) refuse('SMTP_URL and MAIL_FROM are not set');
  return consoleMailer((line) => console.log(line));
}
const mailer = chooseMailer();

// Cookies are for TLS only. The one exception is trying the app from another device on a home network, which has none.
const secureCookies = process.env.INSECURE_COOKIES !== '1';
if (!secureCookies) console.warn('INSECURE_COOKIES=1: session cookies are sent without TLS. Never use this where families sign in.');

/** How pictures are made here. A setting that is wrong stops the server; it does not start half set up. */
function choosePictures() {
  try {
    return picturesFrom(process.env, createVault(secretKey));
  } catch (error) {
    return refuse(error instanceof Error ? error.message : 'the AI settings are wrong');
  }
}
const pictures = choosePictures();
if (process.env.AI_PROVIDER === 'fake') console.warn('AI_PROVIDER=fake: pictures come from the built-in stand-in, not from a model.');
if (!pictures.owner) console.log('AI_PROVIDER is not set: pictures are made only with a family’s own key.');

/** Where voice clips are kept. A real server must be given an object store; settings that are half there stop it. */
function chooseObjects(): ObjectStore {
  let described: ObjectStore | null;
  try {
    described = objectsFrom(process.env);
  } catch (error) {
    return refuse(error instanceof Error ? error.message : 'the object store settings are wrong');
  }
  if (described) return described;
  if (production) refuse('S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY are not set');
  console.log('S3_ENDPOINT is not set: voice clips are kept in memory and are gone when the server stops.');
  return memoryObjects();
}
const clips = createClips(chooseObjects(), secretKey);

const pool = new pg.Pool({ connectionString: databaseUrl, max: 5, connectionTimeoutMillis: 2000 });
pool.on('error', (error) => console.error('database connection lost:', error.message));
const db = drizzle(pool, { schema });

const app = createApp({
  checkDatabase: async () => {
    try {
      await pool.query('select 1');
    } catch (error) {
      console.error('database check failed:', error instanceof Error ? error.message : error);
      throw error;
    }
  },
  family: { db, mailer, secrets: createSecrets(secretKey), library: loadLibrary(process.env.CONTENT_DIR ?? '../../content'), now: Date.now, secureCookies, pictures, clips },
});

// The tables are brought up to this version of the server before it answers anyone.
const ready = migrate(db, { migrationsFolder: process.env.MIGRATIONS_DIR ?? 'drizzle' }).then(
  () =>
    serve({ fetch: app.fetch, port }, (info) => {
      console.log(`api listening on :${info.port}`);
    }),
  (error: unknown) => refuse(`the database could not be prepared: ${error instanceof Error ? error.message : 'unknown'}`),
);

function shutdown() {
  void ready.then((server) => {
    server.close(() => {
      void pool.end().finally(() => process.exit(0));
    });
  });
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
