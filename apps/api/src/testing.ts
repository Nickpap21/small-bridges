import { join } from 'node:path';
import { createApp } from './app';
import { loadLibrary } from './curriculum/library';
import { testDb } from './db/testing';
import type { PicturesDeps } from './family/routes';
import { fakeGenerator } from './generation/fake';
import { createVault } from './generation/vault';
import { memoryMailer } from './mailer';
import { createSecrets } from './secrets';
import { createClips } from './voice/clips';
import { memoryObjects } from './voice/objects';

const CONTENT = join(import.meta.dirname, '../../../content');

/**
 * The whole server for a test: a real PostgreSQL inside the process, the
 * real curriculum, a mailer that keeps its messages, and a clock the test
 * can move. `as` gives a visitor who keeps cookies between requests, the
 * way a browser does.
 */
export async function testServer(pictures: Partial<PicturesDeps> = {}) {
  const db = await testDb();
  const mailer = memoryMailer();
  const clock = { now: Date.UTC(2026, 11, 10, 9, 0) };
  const key = 'a key for tests, thirty-two characters long';
  const fake = fakeGenerator();
  const objects = memoryObjects();
  const app = createApp({
    checkDatabase: () => Promise.resolve(),
    family: {
      db,
      mailer,
      secrets: createSecrets(key),
      library: loadLibrary(CONTENT),
      now: () => clock.now,
      secureCookies: true,
      clips: createClips(objects, key),
      pictures: { owner: fake, service: 'fake', withKey: () => fake, providers: ['anthropic', 'openai', 'google'], vault: createVault(key), dailyCap: 20, dailyCeiling: 500, ...pictures },
    },
  });

  function visitor() {
    let cookie: string | undefined;
    let bearer: string | undefined;
    const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}, signal?: AbortSignal) => {
      // A sound file goes as it is; anything else goes as JSON.
      const sound = body instanceof Uint8Array;
      const response = await app.request(path, {
        method,
        headers: {
          ...(body === undefined || sound ? {} : { 'content-type': 'application/json' }),
          ...(cookie ? { cookie } : {}),
          ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
          ...headers,
        },
        ...(body === undefined ? {} : { body: sound ? body : JSON.stringify(body) }),
        ...(signal ? { signal } : {}),
      });
      const set = response.headers.get('set-cookie');
      if (set) cookie = /=;|Max-Age=0/.test(set) ? undefined : set.split(';')[0];
      return response;
    };
    return {
      get: (path: string) => call('GET', path),
      post: (path: string, body: unknown = {}, headers?: Record<string, string>) => call('POST', path, body, headers),
      put: (path: string, body: unknown) => call('PUT', path, body),
      delete: (path: string) => call('DELETE', path),
      /** Sends a sound file, as the guardian's page does after a recording. */
      upload: (path: string, sound: Uint8Array, type: string, headers: Record<string, string> = {}) => call('PUT', path, sound, { 'content-type': type, ...headers }),
      raw: call,
      hasCookie: () => cookie !== undefined,
      holdToken: (token: string) => {
        bearer = token;
      },
      /** Signs in the way a guardian does: asks for a code, reads the mail, types the code. */
      async signIn(email: string) {
        await call('POST', '/auth/code', { email });
        return call('POST', '/auth/session', { email, code: mailer.codeFor(email) });
      },
    };
  }

  return { app, db, mailer, clock, objects, visitor };
}
