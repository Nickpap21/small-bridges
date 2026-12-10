import { approvePreparation, contentHash, isReady, type Preparation } from '@small-bridges/domain';
import { describe, expect, it } from 'vitest';
import type { Answer, Api } from '../api/client';
import { buildBundledPackage, defaultChild } from '../content/bundled';
import { fetchLesson, pushPreparation, readFamily, syncFamily, withFamily } from './account';
import { startingDevice } from './device';

const NOW = '2026-12-10T09:00:00Z';
const ok = (value: unknown = null): Promise<Answer<unknown>> => Promise.resolve({ ok: true, value });
const no = (error: string): Promise<Answer<unknown>> => Promise.resolve({ ok: false, error });

/** A stand-in for the server that keeps a family the way the real one does: an approval is its own stamp and survives only an unchanged picture. */
function server(start: { child?: unknown; interest?: string | null; preparations?: Preparation[] } = {}) {
  const family: { child: unknown; interest: string | null; preparations: Preparation[] } = { child: start.child ?? null, interest: start.interest ?? null, preparations: [...(start.preparations ?? [])] };
  const calls: string[] = [];
  let down: string | null = null;
  const reach = <Args extends unknown[]>(name: string, work: (...args: Args) => unknown) => {
    return (...args: Args) => {
      calls.push(name);
      return down ? no(down) : ok(work(...args));
    };
  };
  const api = {
    family: reach('family', () => ({ ...family, sent: null, devices: [] })),
    keepChild: reach('keepChild', (child: unknown) => {
      family.child = child;
    }),
    keepInterest: reach('keepInterest', (interest: string) => {
      family.interest = interest;
    }),
    keepDraft: reach('keepDraft', (lessonId: string, draft: unknown) => {
      const before = family.preparations.find((one) => one.lessonId === lessonId);
      const approval = before?.approval && contentHash(before.draft) === contentHash(draft) ? before.approval : null;
      const preparation = { lessonId, draft, approval } as Preparation;
      family.preparations = [...family.preparations.filter((one) => one.lessonId !== lessonId), preparation];
      return { preparation };
    }),
    approve: reach('approve', (lessonId: string) => {
      family.preparations = family.preparations.map((one) => (one.lessonId === lessonId ? approvePreparation(one, NOW) : one));
    }),
  } as unknown as Api;
  return {
    api,
    family,
    calls,
    goDown: (error: string) => {
      down = error;
    },
  };
}

const device = startingDevice();
const [teamChecked] = Object.values(device.preparations);
if (!teamChecked) throw new Error('the starting device holds a picture');
const mine = approvePreparation({ ...teamChecked, approval: null }, NOW);

describe('a device and a family’s account', () => {
  it('a family that holds nothing yet takes what is on the device', async () => {
    const { api, family } = server();
    const synced = await syncFamily(api, { ...device, preparations: { papi: mine } }, false);
    expect(synced.state).toBe('synced');
    expect(family.child).toEqual(device.child);
    expect(family.interest).toBe(device.interest);
    expect(family.preparations).toHaveLength(1);
  });

  it('a family that already holds work is not overwritten by a device that signs in', async () => {
    const theirs = { ...defaultChild, name: { ...defaultChild.name, nominative: 'Μαρία', vocative: 'Μαρία', genitive: 'Μαρίας', article: 'η' as const } };
    const { api, calls } = server({ child: theirs, interest: 'τα τρένα' });
    const synced = await syncFamily(api, device, false);
    expect(calls).toEqual(['family']);
    if (synced.state !== 'synced') throw new Error(synced.state);
    const next = withFamily(device, synced.family);
    expect(next.child.name.nominative).toBe('Μαρία');
    expect(next.interest).toBe('τα τρένα');
    // The family's work replaces the device's own, picture included.
    expect(next.preparations).toEqual({});
    // The lesson on the device stays, sealed for the child as the family has them.
    expect(next.lesson).toEqual(buildBundledPackage(next.child));
  });

  it('changes that did not reach the account are sent before anything is taken from it', async () => {
    const { api, family, calls } = server({ child: defaultChild, interest: 'τα τρένα' });
    await syncFamily(api, { ...device, interest: 'οι δεινόσαυροι' }, true);
    expect(family.interest).toBe('οι δεινόσαυροι');
    expect(calls.at(-1)).toBe('family');
  });

  it('an approval is never sent: the device asks the server to approve what a guardian approved here', async () => {
    const { api, family, calls } = server();
    await pushPreparation(api, mine);
    expect(calls).toEqual(['keepDraft', 'approve']);
    expect(family.preparations.every(isReady)).toBe(true);
    // Sent again unchanged, the server's own stamp is still there and is not asked for twice.
    await pushPreparation(api, mine);
    expect(calls).toEqual(['keepDraft', 'approve', 'keepDraft']);
  });

  it('a picture only the team checked arrives unapproved', async () => {
    const { api, family, calls } = server();
    expect(teamChecked.approval?.by).toBe('editor');
    await pushPreparation(api, teamChecked);
    expect(calls).toEqual(['keepDraft']);
    expect(family.preparations.some(isReady)).toBe(false);
  });

  it('says so when the session is over, and when there is no connection', async () => {
    const out = server();
    out.goDown('signed-out');
    expect(await syncFamily(out.api, device, false)).toEqual({ state: 'signed-out' });
    const off = server();
    off.goDown('offline');
    expect(await syncFamily(off.api, device, true)).toEqual({ state: 'offline' });
  });

  it('reads the server’s answer through the validators: a name with markup comes back clean, a broken picture not at all', () => {
    const family = readFamily({
      child: { ...defaultChild, name: { ...defaultChild.name, nominative: '<b>Άννα</b>' } },
      interest: 42,
      preparations: [{ ...mine, draft: { ...mine.draft, sentence: 'x'.repeat(500) } }, 'nonsense'],
      sent: { lessonId: 'papi', packageId: 'abc' },
      devices: [{ id: 'one', hasSent: true }, { hasSent: true }, null],
    });
    expect(family?.child?.name.nominative).toBe('bΆνναb');
    expect(family?.interest).toBeNull();
    expect(family?.preparations).toEqual({});
    expect(family?.sent).toEqual({ lessonId: 'papi' });
    expect(family?.tablets).toEqual([{ id: 'one', hasSent: true }]);
    expect(readFamily('<html>')).toBeNull();
  });
});

describe('a paired tablet asking for its lesson', () => {
  const pkg = buildBundledPackage(defaultChild);
  const answering = (answer: Answer<unknown>) => ({ deviceLesson: () => Promise.resolve(answer) }) as unknown as Api;

  it('takes a sealed lesson', async () => {
    expect(await fetchLesson(answering({ ok: true, value: { package: pkg } }), 't')).toEqual({ state: 'lesson', package: pkg });
  });

  it('takes nothing that does not pass the validator: a changed sentence no longer matches its approval', async () => {
    const tampered = { ...pkg, draft: { ...pkg.draft, sentence: 'Κάτι άλλο με παπί.' } };
    expect(await fetchLesson(answering({ ok: true, value: { package: tampered } }), 't')).toEqual({ state: 'none' });
    expect(await fetchLesson(answering({ ok: true, value: { package: { ...pkg, approval: null } } }), 't')).toEqual({ state: 'none' });
  });

  it('tells apart "nothing was sent", "no longer paired" and "no connection"', async () => {
    expect(await fetchLesson(answering({ ok: true, value: null }), 't')).toEqual({ state: 'none' });
    expect(await fetchLesson(answering({ ok: false, error: 'revoked' }), 't')).toEqual({ state: 'revoked' });
    expect(await fetchLesson(answering({ ok: false, error: 'offline' }), 't')).toEqual({ state: 'offline' });
  });
});
