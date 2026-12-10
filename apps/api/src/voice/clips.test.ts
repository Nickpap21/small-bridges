import { describe, expect, it } from 'vitest';
import { createClips } from './clips';
import { memoryObjects, objectsFrom, s3Objects } from './objects';

const KEY = 'a key for tests, thirty-two characters long';
const sound = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3, 4, 5, 6, 7, 8]);
const FAMILY = '6f1c1a52-8d1e-4c62-9a0b-2f5d5a1c7e10';
const OTHER = '0b9e7a34-55aa-4b1f-8f43-9e8d6c2b1a00';

describe('a family’s sound files', () => {
  it('come back as they were put', async () => {
    const clips = createClips(memoryObjects(), KEY);
    const clip = clips.fingerprint(sound);
    expect(clip).toMatch(/^[0-9a-f]{64}$/);
    await clips.keep(FAMILY, clip, sound);
    expect(await clips.read(FAMILY, clip)).toEqual(sound);
  });

  it('are not readable in the object store: what lies there is encrypted, under the family and the fingerprint', async () => {
    const objects = memoryObjects();
    const clips = createClips(objects, KEY);
    const clip = clips.fingerprint(sound);
    await clips.keep(FAMILY, clip, sound);
    expect(objects.names()).toEqual([`voice/${FAMILY}/${clip}`]);
    const kept = Buffer.from((await objects.get(`voice/${FAMILY}/${clip}`)) ?? []);
    expect(kept.includes(Buffer.from(sound))).toBe(false);
    expect(kept.length).toBeGreaterThan(sound.length);
  });

  it('open nothing under another family, another name, another server key, or after being changed', async () => {
    const objects = memoryObjects();
    const clips = createClips(objects, KEY);
    const clip = clips.fingerprint(sound);
    await clips.keep(FAMILY, clip, sound);
    const kept = (await objects.get(`voice/${FAMILY}/${clip}`)) ?? new Uint8Array();

    await objects.put(`voice/${OTHER}/${clip}`, kept);
    expect(await clips.read(OTHER, clip)).toBeNull();

    const elsewhere = 'f'.repeat(64);
    await objects.put(`voice/${FAMILY}/${elsewhere}`, kept);
    expect(await clips.read(FAMILY, elsewhere)).toBeNull();

    expect(await createClips(objects, 'another key for tests, also long enough').read(FAMILY, clip)).toBeNull();

    const changed = Uint8Array.from(kept);
    changed[changed.length - 1] = (changed[changed.length - 1] ?? 0) ^ 1;
    await objects.put(`voice/${FAMILY}/${clip}`, changed);
    expect(await clips.read(FAMILY, clip)).toBeNull();
  });

  it('are gone once forgotten, and forgetting twice is fine', async () => {
    const objects = memoryObjects();
    const clips = createClips(objects, KEY);
    const clip = clips.fingerprint(sound);
    await clips.keep(FAMILY, clip, sound);
    await clips.forget(FAMILY, clip);
    await clips.forget(FAMILY, clip);
    expect(objects.names()).toEqual([]);
    expect(await clips.read(FAMILY, clip)).toBeNull();
  });
});

describe('an S3-compatible object store', () => {
  const settings = { endpoint: 'http://storage:3900/', bucket: 'clips', region: 'garage', accessKeyId: 'GKtest', secretAccessKey: 'secret-for-tests' };

  function store(answer: (request: Request) => Response) {
    const asked: Request[] = [];
    const send = ((request: Request) => {
      asked.push(request.clone());
      return Promise.resolve(answer(request));
    }) as typeof fetch;
    return { objects: s3Objects(settings, send), asked };
  }

  it('puts an object at endpoint/bucket/name, signed, with a fingerprint of what it carries', async () => {
    const { objects, asked } = store(() => new Response(null, { status: 200 }));
    await objects.put('voice/family/abc', sound);
    const [request] = asked;
    expect(request?.method).toBe('PUT');
    expect(request?.url).toBe('http://storage:3900/clips/voice/family/abc');
    expect(request?.headers.get('authorization')).toMatch(/^AWS4-HMAC-SHA256 Credential=GKtest\/\d{8}\/garage\/s3\/aws4_request, SignedHeaders=[a-z0-9;-]+, Signature=[0-9a-f]{64}$/);
    expect(request?.headers.get('x-amz-content-sha256')).toMatch(/^[0-9a-f]{64}$/);
    expect(new Uint8Array((await request?.arrayBuffer()) ?? new ArrayBuffer(0))).toEqual(sound);
  });

  it('reads an object back, and says null when there is none', async () => {
    const there = store(() => new Response(sound, { status: 200 }));
    expect(await there.objects.get('voice/family/abc')).toEqual(sound);
    expect(there.asked[0]?.method).toBe('GET');
    const missing = store(() => new Response('<Error><Code>NoSuchKey</Code></Error>', { status: 404 }));
    expect(await missing.objects.get('voice/family/abc')).toBeNull();
  });

  it('removes an object, and does not mind that it was already gone', async () => {
    const gone = store(() => new Response(null, { status: 204 }));
    await gone.objects.remove('voice/family/abc');
    expect(gone.asked[0]?.method).toBe('DELETE');
    await store(() => new Response(null, { status: 404 })).objects.remove('voice/family/abc');
  });

  it('fails loudly when the store refuses, without repeating what the store said', async () => {
    const refused = store(() => new Response('<Error>bucket clips of account 1234 denied</Error>', { status: 403 }));
    await expect(refused.objects.put('voice/family/abc', sound)).rejects.toThrow('object store: put answered 403');
    await expect(refused.objects.get('voice/family/abc')).rejects.toThrow('object store: get answered 403');
    await expect(refused.objects.remove('voice/family/abc')).rejects.toThrow('object store: remove answered 403');
  });
});

describe('the object store’s settings', () => {
  const all = { S3_ENDPOINT: 'http://storage:3900', S3_BUCKET: 'clips', S3_ACCESS_KEY_ID: 'GKtest', S3_SECRET_ACCESS_KEY: 'secret' };

  it('describe a store when they are all there, and none when none is', () => {
    expect(objectsFrom(all)).not.toBeNull();
    expect(objectsFrom({})).toBeNull();
  });

  it('are an error when only some are there, or when the address is not one', () => {
    expect(() => objectsFrom({ ...all, S3_BUCKET: '' })).toThrow('S3_BUCKET is not set');
    expect(() => objectsFrom({ S3_ENDPOINT: all.S3_ENDPOINT })).toThrow('S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY are not set');
    expect(() => objectsFrom({ ...all, S3_ENDPOINT: 'storage:3900' })).toThrow('S3_ENDPOINT must be an http(s) address');
  });
});
