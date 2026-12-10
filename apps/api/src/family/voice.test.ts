import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CLIP_MAX_BYTES, VOICE_CLIPS_AT_MOST, readLessonPackage, type LessonPackage, type VoiceClip } from '@small-bridges/domain';
import { beforeAll, describe, expect, it } from 'vitest';
import { guardians, voiceClips } from '../db/schema';
import { testServer } from '../testing';

let server: Awaited<ReturnType<typeof testServer>>;
beforeAll(async () => {
  server = await testServer();
});
type Visitor = ReturnType<typeof server.visitor>;

const yannis = { name: { article: 'ο', nominative: 'Γιάννης', vocative: 'Γιάννη', genitive: 'Γιάννη' }, token: 'triangle', writingMode: 'trace', sound: 'normal', motion: 'calm' };

function draft(file: string) {
  const { lesson, interest, sentence, caption, description, scene } = JSON.parse(readFileSync(join(import.meta.dirname, '../../../../content/drafts', `${file}.json`), 'utf8')) as Record<string, unknown>;
  return { lessonId: lesson, interest, sentence, caption, description, scene };
}

/** The first bytes of a WebM file, then whatever makes this recording its own. */
const webm = (...rest: number[]) => new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, ...rest]);
const mp4 = (...rest: number[]) => new Uint8Array([0, 0, 0, 0x1c, 0x66, 0x74, 0x79, 0x70, ...rest]);
const place = (kind: string, text: string) => `/family/voice/${kind}/${encodeURIComponent(text)}`;

let nth = 0;
/** A guardian whose family has a child and an approved picture for «παπί». */
async function guardian(): Promise<Visitor> {
  const visitor = server.visitor();
  nth += 1;
  await visitor.signIn(`voice${nth}@example.gr`);
  await visitor.put('/family/child', { child: yannis });
  await visitor.put('/family/preparations/papi', { draft: draft('papi-trains') });
  await visitor.post('/family/preparations/papi/approval');
  return visitor;
}

async function familyIdOf(visitor: Visitor): Promise<string> {
  const { email } = (await (await visitor.get('/auth/me')).json()) as { email: string };
  return (await server.db.select().from(guardians)).find((row) => row.email === email)?.familyId ?? '';
}

async function pair(visitor: Visitor): Promise<Visitor> {
  const tablet = server.visitor();
  const started = (await (await tablet.post('/pairings')).json()) as { id: string; code: string; secret: string };
  await visitor.post('/family/devices', { code: started.code });
  const { token } = (await (await tablet.post(`/pairings/${started.id}/collect`, { secret: started.secret })).json()) as { token: string };
  tablet.holdToken(token);
  return tablet;
}

const voiceOf = async (visitor: Visitor) => ((await (await visitor.get('/family')).json()) as { voice: VoiceClip[] }).voice;
const record = async (visitor: Visitor, kind: string, text: string, sound: Uint8Array, type = 'audio/webm;codecs=opus') => {
  const response = await visitor.upload(place(kind, text), sound, type);
  expect(response.status).toBe(200);
  return ((await response.json()) as { clip: VoiceClip }).clip;
};
const bytes = async (response: Response) => new Uint8Array(await response.arrayBuffer());
const objectsOf = (familyId: string) => server.objects.names().filter((name) => name.startsWith(`voice/${familyId}/`));

describe('recording a voice clip', () => {
  it('needs a signed-in guardian', async () => {
    expect((await server.visitor().upload(place('letter', 'π'), webm(1), 'audio/webm')).status).toBe(401);
    expect((await server.visitor().get(`/family/voice/${'a'.repeat(64)}`)).status).toBe(401);
    expect((await server.visitor().delete(place('letter', 'π'))).status).toBe(401);
  });

  it('keeps the clip with the family: what it is of, its fingerprint, its kind of file and its size', async () => {
    const visitor = await guardian();
    const clip = await record(visitor, 'letter', 'π', webm(1, 2, 3));
    expect(clip).toEqual({ kind: 'letter', text: 'π', key: 'letter:π', clip: expect.stringMatching(/^[0-9a-f]{64}$/) as string, type: 'audio/webm', size: 7 });
    expect(await voiceOf(visitor)).toEqual([clip]);
  });

  it('gives the sound back to the family as it was, as a file and never as a page', async () => {
    const visitor = await guardian();
    const clip = await record(visitor, 'word', 'παπί', mp4(9, 8, 7), 'audio/mp4');
    const response = await visitor.get(`/family/voice/${clip.clip}`);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/octet-stream');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(await bytes(response)).toEqual(mp4(9, 8, 7));
  });

  it('keeps the sound encrypted in the object store, under the family', async () => {
    const visitor = await guardian();
    const clip = await record(visitor, 'letter', 'α', webm(4, 5, 6, 7, 8, 9, 10, 11));
    const familyId = await familyIdOf(visitor);
    expect(objectsOf(familyId)).toEqual([`voice/${familyId}/${clip.clip}`]);
    const kept = Buffer.from((await server.objects.get(`voice/${familyId}/${clip.clip}`)) ?? []);
    expect(kept.includes(Buffer.from(webm(4, 5, 6, 7, 8, 9, 10, 11)))).toBe(false);
  });

  it('is one clip for a letter with or without its accent', async () => {
    const visitor = await guardian();
    await record(visitor, 'letter', 'ι', webm(1));
    await record(visitor, 'letter', 'ί', webm(2));
    expect((await voiceOf(visitor)).map(({ key, text }) => [key, text])).toEqual([['letter:ι', 'ί']]);
  });

  it('refuses what is not a letter, a syllable or a word, and what is not a sound file', async () => {
    const visitor = await guardian();
    const refused = async (path: string, sound: Uint8Array, type: string, status: number, error: string) => {
      const response = await visitor.upload(path, sound, type);
      expect([response.status, await response.json()]).toEqual([status, { error }]);
    };
    await refused(place('sentence', 'το παπί'), webm(1), 'audio/webm', 400, 'bad-item');
    await refused(place('letter', 'πα'), webm(1), 'audio/webm', 400, 'bad-item');
    await refused(place('word', 'duck'), webm(1), 'audio/webm', 400, 'bad-item');
    await refused(place('word', '<script>'), webm(1), 'audio/webm', 400, 'bad-item');
    // A file that says it is one kind and begins like another, or like nothing.
    await refused(place('letter', 'π'), new Uint8Array([0x3c, 0x68, 0x74, 0x6d, 0x6c, 0x3e]), 'audio/webm', 400, 'bad-sound');
    await refused(place('letter', 'π'), webm(1), 'audio/mp4', 400, 'bad-sound');
    await refused(place('letter', 'π'), new Uint8Array(), 'audio/webm', 400, 'bad-sound');
    await refused(place('letter', 'π'), webm(1), 'audio/wav', 415, 'not-json');
    await refused(place('letter', 'π'), webm(1), 'text/html', 415, 'not-json');
    // JSON gets past the door, but it is not a sound file.
    const json = await visitor.put(place('letter', 'π'), { sound: 'AAAA' });
    expect([json.status, await json.json()]).toEqual([415, { error: 'bad-type' }]);
    expect(await voiceOf(visitor)).toEqual([]);
    expect(objectsOf(await familyIdOf(visitor))).toEqual([]);
  });

  it('refuses a file larger than a clip can be', async () => {
    const visitor = await guardian();
    const large = new Uint8Array(CLIP_MAX_BYTES + 1);
    large.set(webm());
    expect((await visitor.upload(place('letter', 'π'), large, 'audio/webm')).status).toBe(413);
    const largest = new Uint8Array(CLIP_MAX_BYTES);
    largest.set(webm());
    expect((await visitor.upload(place('letter', 'π'), largest, 'audio/webm')).status).toBe(200);
  });

  it('is refused when the browser says the request comes from another site', async () => {
    const visitor = await guardian();
    const response = await visitor.upload(place('letter', 'π'), webm(1), 'audio/webm', { 'sec-fetch-site': 'cross-site' });
    expect([response.status, await response.json()]).toEqual([403, { error: 'elsewhere' }]);
  });

  it('keeps no more clips than a family may have, but always lets one be recorded again', async () => {
    const visitor = await guardian();
    const familyId = await familyIdOf(visitor);
    const alphabet = [...'αβγδεζηθικλμνξοπρστυφχψω'];
    const rows = alphabet.flatMap((a) => alphabet.map((b) => a + b)).slice(0, VOICE_CLIPS_AT_MOST);
    await server.db.insert(voiceClips).values(rows.map((text) => ({ familyId, key: `syllable:${text}`, kind: 'syllable', text, clip: 'a'.repeat(64), type: 'audio/webm', size: 5 })));
    const full = await visitor.upload(place('word', 'παπί'), webm(1), 'audio/webm');
    expect([full.status, await full.json()]).toEqual([409, { error: 'full' }]);
    expect((await visitor.upload(place('syllable', 'αα'), webm(2), 'audio/webm')).status).toBe(200);
  });

  it('says so, and keeps nothing, when the object store cannot be reached', async () => {
    const visitor = await guardian();
    const put = server.objects.put;
    server.objects.put = () => Promise.reject(new Error('object store: put answered 503'));
    try {
      const response = await visitor.upload(place('letter', 'π'), webm(1), 'audio/webm');
      expect([response.status, await response.json()]).toEqual([503, { error: 'storage' }]);
    } finally {
      server.objects.put = put;
    }
    expect(await voiceOf(visitor)).toEqual([]);
  });
});

describe('recording again, and removing', () => {
  it('a new recording takes the place of the old one, whose sound is deleted', async () => {
    const visitor = await guardian();
    const familyId = await familyIdOf(visitor);
    const first = await record(visitor, 'letter', 'π', webm(1));
    const second = await record(visitor, 'letter', 'π', webm(2));
    expect(second.clip).not.toBe(first.clip);
    expect(await voiceOf(visitor)).toEqual([second]);
    expect(objectsOf(familyId)).toEqual([`voice/${familyId}/${second.clip}`]);
    expect((await visitor.get(`/family/voice/${first.clip}`)).status).toBe(404);
  });

  it('removing a clip deletes its row and its sound; removing what is not there is fine', async () => {
    const visitor = await guardian();
    const familyId = await familyIdOf(visitor);
    const clip = await record(visitor, 'syllable', 'πα', webm(1));
    await record(visitor, 'syllable', 'πί', webm(2));
    expect((await visitor.delete(place('syllable', 'πα'))).status).toBe(204);
    expect((await voiceOf(visitor)).map(({ key }) => key)).toEqual(['syllable:πί']);
    expect(objectsOf(familyId)).toHaveLength(1);
    expect((await visitor.get(`/family/voice/${clip.clip}`)).status).toBe(404);
    expect((await visitor.delete(place('syllable', 'πα'))).status).toBe(204);
    expect((await visitor.delete(place('sentence', 'πα'))).status).toBe(400);
  });

  it('the same sound under two names is kept until both are gone', async () => {
    const visitor = await guardian();
    const familyId = await familyIdOf(visitor);
    const one = await record(visitor, 'syllable', 'πα', webm(7));
    const two = await record(visitor, 'word', 'παπί', webm(7));
    expect(one.clip).toBe(two.clip);
    await visitor.delete(place('syllable', 'πα'));
    expect((await visitor.get(`/family/voice/${two.clip}`)).status).toBe(200);
    await visitor.delete(place('word', 'παπί'));
    expect(objectsOf(familyId)).toEqual([]);
  });
});

describe('whose clips they are', () => {
  it('another family cannot hear, replace or remove them', async () => {
    const mine = await guardian();
    const other = await guardian();
    const clip = await record(mine, 'letter', 'π', webm(1));
    expect((await other.get(`/family/voice/${clip.clip}`)).status).toBe(404);
    expect((await other.delete(place('letter', 'π'))).status).toBe(204);
    await record(other, 'letter', 'π', webm(2));
    expect(await voiceOf(mine)).toEqual([clip]);
    expect(await bytes(await mine.get(`/family/voice/${clip.clip}`))).toEqual(webm(1));
    expect((await mine.get('/family/voice/not-a-fingerprint')).status).toBe(404);
  });
});

describe('clips and the lesson on the tablet', () => {
  const lessonOf = async (tablet: Visitor) => ((await (await tablet.get('/device/lesson')).json()) as { package: LessonPackage }).package;

  it('a lesson is sent with the family’s clips for what it says', async () => {
    const visitor = await guardian();
    const tablet = await pair(visitor);
    const letter = await record(visitor, 'letter', 'π', webm(1));
    const word = await record(visitor, 'word', 'παπί', webm(2));
    await record(visitor, 'word', 'μαμά', webm(3));
    await visitor.post('/family/sent', { lessonId: 'papi' });
    const received = await lessonOf(tablet);
    expect(received.voice).toEqual([letter, word]);
    expect(readLessonPackage(received)).not.toBeNull();
  });

  it('a lesson already sent is sealed again when a clip is recorded or removed', async () => {
    const visitor = await guardian();
    const tablet = await pair(visitor);
    await visitor.post('/family/sent', { lessonId: 'papi' });
    const before = await lessonOf(tablet);
    expect(before.voice).toEqual([]);

    const clip = await record(visitor, 'syllable', 'πα', webm(1));
    const after = await lessonOf(tablet);
    expect(after.voice).toEqual([clip]);
    expect(after.id).not.toBe(before.id);

    await visitor.delete(place('syllable', 'πα'));
    expect((await lessonOf(tablet)).id).toBe(before.id);
  });

  it('the family’s tablet can fetch the sound; a stranger and another family’s tablet cannot', async () => {
    const visitor = await guardian();
    const tablet = await pair(visitor);
    const clip = await record(visitor, 'letter', 'π', webm(1, 1, 1));
    const response = await tablet.get(`/device/voice/${clip.clip}`);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/octet-stream');
    expect(await bytes(response)).toEqual(webm(1, 1, 1));

    expect((await server.visitor().get(`/device/voice/${clip.clip}`)).status).toBe(401);
    const elsewhere = await pair(await guardian());
    expect((await elsewhere.get(`/device/voice/${clip.clip}`)).status).toBe(404);
    expect((await tablet.get('/device/voice/..%2F..%2Fetc')).status).toBe(404);
  });
});

describe('leaving with the clips, or leaving none behind', () => {
  it('the family’s export holds every clip with its sound', async () => {
    const visitor = await guardian();
    await record(visitor, 'letter', 'π', webm(1, 2, 3));
    const file = (await (await visitor.get('/family/export')).json()) as { voice: unknown };
    expect(file.voice).toEqual([{ kind: 'letter', text: 'π', type: 'audio/webm', sound: Buffer.from(webm(1, 2, 3)).toString('base64') }]);
  });

  it('deleting the family deletes its sounds from the object store, and nobody else’s', async () => {
    const other = await guardian();
    const kept = await record(other, 'letter', 'π', webm(5));
    const visitor = await guardian();
    const familyId = await familyIdOf(visitor);
    await record(visitor, 'letter', 'π', webm(1));
    await record(visitor, 'word', 'παπί', webm(2));
    expect(objectsOf(familyId)).toHaveLength(2);
    expect((await visitor.delete('/family')).status).toBe(204);
    expect(objectsOf(familyId)).toEqual([]);
    expect((await server.db.select().from(voiceClips)).filter((row) => row.familyId === familyId)).toEqual([]);
    expect((await other.get(`/family/voice/${kept.clip}`)).status).toBe(200);
  });

  it('a family is not deleted while its sounds cannot be', async () => {
    const visitor = await guardian();
    await record(visitor, 'letter', 'π', webm(1));
    const remove = server.objects.remove;
    server.objects.remove = () => Promise.reject(new Error('object store: remove answered 503'));
    try {
      const response = await visitor.delete('/family');
      expect([response.status, await response.json()]).toEqual([503, { error: 'storage' }]);
    } finally {
      server.objects.remove = remove;
    }
    expect((await visitor.get('/family')).status).toBe(200);
    expect((await visitor.delete('/family')).status).toBe(204);
  });
});
