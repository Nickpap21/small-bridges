import { createHash } from 'node:crypto';
import { AwsClient } from 'aws4fetch';

/**
 * Where sound files are kept: a bucket of an S3-compatible object store
 * (ADR 0017). The server only ever puts one object, reads one back or
 * removes one, each by its full name; it never lists a bucket.
 */
export interface ObjectStore {
  put(name: string, bytes: Uint8Array): Promise<void>;
  /** Null when there is no such object. */
  get(name: string): Promise<Uint8Array | null>;
  /** Removing an object that is not there is not an error. */
  remove(name: string): Promise<void>;
}

/** Objects kept in the process. For tests, and for a developer's machine with no object store. */
export function memoryObjects(): ObjectStore & { names(): string[] } {
  const kept = new Map<string, Uint8Array>();
  return {
    put: (name, bytes) => {
      kept.set(name, Uint8Array.from(bytes));
      return Promise.resolve();
    },
    get: (name) => Promise.resolve(kept.get(name) ?? null),
    remove: (name) => {
      kept.delete(name);
      return Promise.resolve();
    },
    names: () => [...kept.keys()].sort(),
  };
}

export interface S3Settings {
  /** Where the store answers, e.g. `https://s3.example.eu` or `http://storage:3900`. */
  endpoint: string;
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
}

/** How long one request to the store may take before the server gives up on it. */
const PATIENCE_MS = 10_000;

/**
 * Any S3-compatible store, addressed as `endpoint/bucket/name`, which every
 * such store understands. `send` is the network; a test passes its own.
 */
export function s3Objects(settings: S3Settings, send: typeof fetch = fetch): ObjectStore {
  const client = new AwsClient({ accessKeyId: settings.accessKeyId, secretAccessKey: settings.secretAccessKey, service: 's3', region: settings.region, retries: 2 });
  const address = (name: string) => `${settings.endpoint.replace(/\/+$/, '')}/${encodeURIComponent(settings.bucket)}/${name.split('/').map(encodeURIComponent).join('/')}`;
  const ask = async (method: string, name: string, bytes?: Uint8Array): Promise<Response> => {
    // The request is signed together with a fingerprint of what it carries, so that it cannot be changed on the way.
    const carried = createHash('sha256')
      .update(bytes ?? new Uint8Array())
      .digest('hex');
    const request = await client.sign(address(name), { method, headers: { 'X-Amz-Content-Sha256': carried }, ...(bytes ? { body: bytes } : {}) });
    return send(request, { signal: AbortSignal.timeout(PATIENCE_MS) });
  };
  // What the store answered may name the bucket; only the status goes into the error.
  const failed = (what: string, response: Response) => new Error(`object store: ${what} answered ${response.status}`);
  return {
    async put(name, bytes) {
      const response = await ask('PUT', name, bytes);
      if (!response.ok) throw failed('put', response);
    },
    async get(name) {
      const response = await ask('GET', name);
      if (response.status === 404) return null;
      if (!response.ok) throw failed('get', response);
      return new Uint8Array(await response.arrayBuffer());
    },
    async remove(name) {
      const response = await ask('DELETE', name);
      if (!response.ok && response.status !== 404) throw failed('remove', response);
    },
  };
}

/** The object store the settings describe, or null when none is described. Settings that are only half there are an error. */
export function objectsFrom(env: Record<string, string | undefined>): ObjectStore | null {
  const names = ['S3_ENDPOINT', 'S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY'] as const;
  const [endpoint, bucket, accessKeyId, secretAccessKey] = names.map((name) => env[name]?.trim() ?? '');
  if (!endpoint && !bucket && !accessKeyId && !secretAccessKey) return null;
  const missing = names.filter((name) => !env[name]?.trim());
  if (missing.length > 0) throw new Error(`${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} not set`);
  if (!/^https?:\/\/[^\s/]+(\/[^\s]*)?$/.test(endpoint ?? '')) throw new Error('S3_ENDPOINT must be an http(s) address');
  return s3Objects({ endpoint: endpoint ?? '', bucket: bucket ?? '', accessKeyId: accessKeyId ?? '', secretAccessKey: secretAccessKey ?? '', region: env.S3_REGION?.trim() || 'us-east-1' });
}
