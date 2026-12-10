/**
 * The app's one way to the server. A device with no account and no pairing
 * never calls it. Every answer comes back as a value, never as an exception:
 * either what was asked for, or a short code that says why not. `offline`
 * stands for everything that is not an answer from our own API (no
 * connection, no server, a page in its place). A refusal may say more than
 * its code, such as when to try again: that is `more`, and it is read like
 * anything else from outside.
 */
export type Answer<T> = { ok: true; value: T } | { ok: false; error: string; more?: unknown };

interface Call {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  path: string;
  body?: unknown;
  /** A paired tablet's own token. A guardian's session travels in a cookie the app cannot read. */
  token?: string;
  /** Lets whoever asked stop waiting. The answer is then `stopped`. */
  signal?: AbortSignal;
}

async function call({ method, path, body, token, signal }: Call): Promise<Answer<unknown>> {
  try {
    const response = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      ...(signal ? { signal } : {}),
    });
    if (response.status === 204) return { ok: true, value: null };
    if (!(response.headers.get('Content-Type') ?? '').startsWith('application/json')) return { ok: false, error: 'offline' };
    const data: unknown = await response.json();
    if (response.ok) return { ok: true, value: data };
    const error = (data as { error?: unknown } | null)?.error;
    return { ok: false, error: typeof error === 'string' ? error : 'server', more: data };
  } catch {
    return { ok: false, error: signal?.aborted ? 'stopped' : 'offline' };
  }
}

const place = (kind: string, text: string) => `/family/voice/${encodeURIComponent(kind)}/${encodeURIComponent(text)}`;

/** Sends a sound file as it is. The answer is JSON, like every other answer. */
async function upload(path: string, sound: Blob, type: string): Promise<Answer<unknown>> {
  try {
    const response = await fetch(`/api${path}`, { method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': type }, body: sound });
    if (!(response.headers.get('Content-Type') ?? '').startsWith('application/json')) return { ok: false, error: 'offline' };
    const data: unknown = await response.json();
    if (response.ok) return { ok: true, value: data };
    const error = (data as { error?: unknown } | null)?.error;
    return { ok: false, error: typeof error === 'string' ? error : 'server' };
  } catch {
    return { ok: false, error: 'offline' };
  }
}

/** Fetches a sound file. Whoever asked checks its fingerprint before keeping it. */
async function sound(path: string, token?: string): Promise<Answer<ArrayBuffer>> {
  try {
    const response = await fetch(`/api${path}`, { credentials: 'same-origin', headers: token ? { Authorization: `Bearer ${token}` } : {} });
    const kind = response.headers.get('Content-Type') ?? '';
    if (response.ok && kind.startsWith('application/octet-stream')) return { ok: true, value: await response.arrayBuffer() };
    if (!kind.startsWith('application/json')) return { ok: false, error: 'offline' };
    const error = ((await response.json()) as { error?: unknown } | null)?.error;
    return { ok: false, error: typeof error === 'string' ? error : 'server' };
  } catch {
    return { ok: false, error: 'offline' };
  }
}

/** What the server says is not trusted more than what the device stored: the caller reads it through the domain's validators. */
export const api = {
  askCode: (email: string) => call({ method: 'POST', path: '/auth/code', body: { email } }),
  signIn: (email: string, code: string) => call({ method: 'POST', path: '/auth/session', body: { email, code } }),
  signOut: () => call({ method: 'DELETE', path: '/auth/session' }),
  family: () => call({ method: 'GET', path: '/family' }),
  keepChild: (child: unknown) => call({ method: 'PUT', path: '/family/child', body: { child } }),
  keepInterest: (interest: string) => call({ method: 'PUT', path: '/family/interest', body: { interest } }),
  keepDraft: (lessonId: string, draft: unknown) => call({ method: 'PUT', path: `/family/preparations/${encodeURIComponent(lessonId)}`, body: { draft } }),
  approve: (lessonId: string) => call({ method: 'POST', path: `/family/preparations/${encodeURIComponent(lessonId)}/approval`, body: {} }),
  /** Asks for a picture about what the child loves. It can take a minute; `signal` stops it. */
  generate: (lessonId: string, interest: string, signal?: AbortSignal) =>
    call({ method: 'POST', path: `/family/preparations/${encodeURIComponent(lessonId)}/generation`, body: { interest }, ...(signal ? { signal } : {}) }),
  pictures: () => call({ method: 'GET', path: '/family/ai' }),
  keepKey: (provider: string, key: string) => call({ method: 'PUT', path: '/family/ai/key', body: { provider, key } }),
  forgetKey: () => call({ method: 'DELETE', path: '/family/ai/key' }),
  /** The guardian's recorded voice (ADR 0017): one clip for a letter, a syllable or a word. */
  keepClip: (kind: string, text: string, recorded: Blob, type: string) => upload(place(kind, text), recorded, type),
  forgetClip: (kind: string, text: string) => call({ method: 'DELETE', path: place(kind, text) }),
  clip: (fingerprint: string) => sound(`/family/voice/${encodeURIComponent(fingerprint)}`),
  send: (lessonId: string) => call({ method: 'POST', path: '/family/sent', body: { lessonId } }),
  addTablet: (code: string) => call({ method: 'POST', path: '/family/devices', body: { code } }),
  removeTablet: (id: string) => call({ method: 'DELETE', path: `/family/devices/${encodeURIComponent(id)}` }),
  forgetFamily: () => call({ method: 'DELETE', path: '/family' }),
  startPairing: () => call({ method: 'POST', path: '/pairings', body: {} }),
  collect: (id: string, secret: string) => call({ method: 'POST', path: `/pairings/${encodeURIComponent(id)}/collect`, body: { secret } }),
  deviceLesson: (token: string) => call({ method: 'GET', path: '/device/lesson', token }),
  deviceClip: (token: string, fingerprint: string) => sound(`/device/voice/${encodeURIComponent(fingerprint)}`, token),
  deviceHolds: (token: string, packageId: string) => call({ method: 'PUT', path: '/device/holds', body: { packageId }, token }),
};

export type Api = typeof api;

/** Where a guardian downloads everything the family holds. The browser asks for it itself, with the session cookie. */
export const EXPORT_ADDRESS = '/api/family/export';
